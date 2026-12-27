"""Pure alert rules. Only fixed labels and numeric measurements leave the host."""
from dataclasses import dataclass
from datetime import datetime
import hashlib
import json
import os
import tempfile
from zoneinfo import ZoneInfo

MOSCOW = ZoneInfo('Europe/Moscow')
SERVICES = {'app':'Backend', 'bot':'Бот', 'postgres':'PostgreSQL', 'minio':'MinIO',
            'caddy':'Caddy', 'telegram-proxy':'Прокси Telegram'}
DEFAULTS = {
    'DISK_WARN':80, 'DISK_CRIT':90, 'INODE_WARN':80, 'INODE_CRIT':90,
    'RAM_MIN':10, 'RAM_SECONDS':300, 'SWAP_WARN':90, 'CPU_MAX':95, 'CPU_SECONDS':600,
    'SERVICE_SECONDS':60, 'TELEGRAM_SECONDS':180, 'POLL_MAX_SECONDS':90,
    'RESTART_COUNT':3, 'RESTART_WINDOW':600, 'BACKUP_HOURS':26,
    'VIDEO_SECONDS':1200, 'QUEUE_SECONDS':300, 'CERT_WARN_HOURS':48, 'CERT_CRIT_HOURS':24,
    'NOTIFY_INTERVAL':60, 'RETRY_MAX_SECONDS':900,
}


def settings(env):
    cfg = {key:int(env.get(key, default)) for key,default in DEFAULTS.items()}
    for key in cfg:
        if cfg[key] <= 0:
            raise ValueError(key)
    for key in ('DISK', 'INODE'):
        if not cfg[key+'_WARN'] < cfg[key+'_CRIT'] <= 100:
            raise ValueError(key)
    if cfg['CERT_WARN_HOURS'] <= cfg['CERT_CRIT_HOURS']:
        raise ValueError('CERT_WARN_HOURS')
    if max(cfg['CPU_MAX'],cfg['RAM_MIN'],cfg['SWAP_WARN']) > 100:
        raise ValueError('Percentage')
    return cfg


def moscow(ts):
    return datetime.fromtimestamp(ts,MOSCOW).strftime('%d.%m %H:%M')


def measure_cpu(state, counters):
    prev = state.get('cpu')
    state['cpu'] = counters
    total, idle = counters
    if prev and total > prev[0] and idle >= prev[1]:
        return max(0,100*(1-(idle-prev[1])/(total-prev[0])))
    return None


def restarts(state, name, container, now, window):
    previous = state.setdefault('restarts',{}).get(name,{})
    history = []
    # A new container may have already restarted several times between samples.
    # Its initial count is attributable to this window only if creation was recent.
    if previous.get('id') == container['id']:
        history = [pair for pair in previous['history'] if now-window < pair[0] <= now]
        delta = container['restarts']-previous['count']
        if delta > 0:
            history.append([now,delta])
    elif container.get('created') is not None and now-window < container['created'] <= now and container['restarts']:
        history.append([container['created'],container['restarts']])
    state['restarts'][name] = dict(id=container['id'],count=container['restarts'],history=history)
    return sum(pair[1] for pair in history)


@dataclass
class Check:
    title: str
    level: int = 0  # 0 healthy, 1 warning, 2 critical
    delay: int = 0
    detail: str = ''
    revision: int = 0
    elapsed: int = 0


def rules(state, s, now, c):
    checks = {}
    for key,label in [('disk','Заполнение диска'),('inode','Использование inode')]:
        used = s[key]
        level = 2 if used >= c[key.upper()+'_CRIT'] else int(used >= c[key.upper()+'_WARN'])
        detail = f'Занято {used:.1f}%.'
        if key == 'disk':
            detail += f" Свободно {s['free']:.1f} ГБ."
        checks[key] = Check(label,level,detail=detail)
    cpu = measure_cpu(state,s['cpu'])
    if cpu is not None:
        checks['cpu'] = Check('Высокая нагрузка CPU',int(cpu>c['CPU_MAX']),c['CPU_SECONDS'],f'{cpu:.1f}%.')
    checks['ram'] = Check('Недостаточно RAM',int(s['ram']<c['RAM_MIN']),c['RAM_SECONDS'],
                          f"Доступно {s['ram']:.1f}%.")
    checks['swap'] = Check('Заполнение swap',int(s['swap']>=c['SWAP_WARN']),c['RAM_SECONDS'],f"{s['swap']:.1f}%.")
    last = s['backup']
    failed = s['backup_failed'] or not last or now-last > c['BACKUP_HOURS']*3600
    detail = 'Последняя ежедневная копия — '+(moscow(last) if last else 'не найдена')+'.'
    if s['backup_failed']:
        reason = {'lock':'Уже идёт копирование','inventory':'Не удалось оценить размер данных',
                  'disk_full':'Недостаточно свободного места','snapshot':'Не удалось создать снимок',
                  'integrity':'Копия не прошла проверку','pending':'Есть незавершённые загрузки',
                  'rotation':'Ошибка ротации'}.get(s.get('backup_phase'),'Проверьте службу и таймер')
        detail += ' '+reason+'.'
    checks['backup'] = Check('Ошибка резервного копирования',2*failed,
                             detail=detail+f" Свободно {s['free']:.1f} ГБ.")
    checks['subscription'] = Check('Ошибка обновления подписки',int(s['subscription_failed']))
    delay = c['SERVICE_SECONDS']
    checks['docker'] = Check('Docker недоступен',2*(s['containers'] is None),delay)
    if s['containers'] is None:
        return checks  # Unknown measurements must not close open incidents.
    for name,title in SERVICES.items():
        item = s['containers'].get(name)
        if name in ('app','bot') and s['maintenance']:
            continue
        if item:
            count = restarts(state,name,item,now,c['RESTART_WINDOW'])
            checks['restart.'+name] = Check('Частые перезапуски · '+title,2*(count>=c['RESTART_COUNT']),
                                            detail=f"За {c['RESTART_WINDOW']} с — {count}.")
        if name in ('bot','telegram-proxy'):
            continue
        # The Docker checks for Caddy and app both depend on /ready.
        ok = item and item['running']
        if name in ('postgres','minio'):
            ok = ok and item['healthy'] and s[name]
        if name == 'app':
            ok = ok and s['live']
            if ok and not s['ready'] and not (s['postgres'] and s['minio']):
                continue
            ok = ok and s['ready']
        if name == 'caddy':
            ok = ok and s['cert'] is not None
            # A working TLS listener may still return 502. Only attribute a failed
            # reverse proxy check to Caddy if the upstream is independently ready.
            if ok and not item['healthy']:
                if s['maintenance'] or not s['ready']:
                    continue
                ok = False
        checks[name] = Check(title+' недоступен',0 if ok else 2,delay)
    hours = s['cert']
    if hours is not None:
        level = 2 if hours <= c['CERT_CRIT_HOURS'] else int(hours <= c['CERT_WARN_HOURS'])
        checks['cert'] = Check('Истекает HTTPS-сертификат',level,detail=f'Осталось {hours:.1f} ч.')
    if not s['maintenance']:
        proxy = s['proxy']
        age = s['poll_age']
        polling = age is not None and 0 <= age <= c['POLL_MAX_SECONDS']
        checks['telegram'] = Check('Telegram недоступен',0 if polling and proxy else 2,c['TELEGRAM_SECONDS'],
                                   'Нет связи через прокси.' if not proxy else 'Бот не получает обновления.',
                                   elapsed=age if proxy and age and age>0 else 0)
    if s['postgres'] and not s['maintenance']:
        queue = s['queue']
        checks['video.probe'] = Check('Недоступна проверка очереди видео',int(queue is None),delay)
        if queue is not None:
            failed,revision,running,waiting,oldest = queue
            checks['video.failed'] = Check('Исчерпаны попытки обработки видео',2*bool(failed),
                                           detail=f'Не обработано роликов — {failed}.',revision=revision)
            stalled = running > c['VIDEO_SECONDS'] or (not running and oldest > c['QUEUE_SECONDS'])
            checks['video.stalled'] = Check('Задержка обработки видео',2*stalled,
                                            detail=f'Обработка {running} с. В очереди — {waiting}.')
    return checks


def transitions(state, checks, now):
    active = state.setdefault('active',{})
    changes = []
    for key,check in checks.items():
        if not check.level:
            old = active.pop(key,None)
            if old and old.get('level'):
                changes.append(dict(key=key,title=old['title'],level=0,at=now,since=old['since'],detail=''))
            continue
        item = active.setdefault(key,dict(since=now-check.elapsed,level=0,title=check.title))
        if now-item['since'] < check.delay:
            continue
        changed = check.level != item['level'] or check.revision > item.get('revision',0)
        if changed:
            item.update(level=check.level,revision=check.revision,at=now,detail=check.detail)
            changes.append(dict(key=key,title=check.title,level=check.level,at=now,
                                since=item['since'],detail=check.detail))
    return changes


def message(events):
    lines = ['Богиня · '+moscow(events[-1]['at'])+' МСК']
    for e in events:
        if not e['level']:
            minutes,seconds = divmod(max(0,e['at']-e['since']),60)
            titles = {'backup':'Резервная копия снова актуальна','telegram':'Telegram снова доступен',
                      'cpu':'Нагрузка CPU снизилась','ram':'Доступной памяти достаточно',
                      'video.failed':'Нет видео с исчерпанными попытками','video.stalled':'Очередь видео в норме',
                      'video.probe':'Проверка очереди видео работает','cert':'Сертификат HTTPS обновлён',
                      'disk':'Свободного места достаточно','inode':'Достаточно свободных inode',
                      'swap':'Использование swap снизилось','subscription':'Подписка снова обновляется',
                      'docker':'Docker снова доступен'}
            key = e['key']
            if key.startswith('restart.'):
                title = 'Перезапуски прекратились · '+SERVICES[key.split('.')[1]]
            else:
                title = titles.get(key, SERVICES.get(key,'Сервис')+' снова доступен')
            lines.append(f"🟢 {title}. Сбой длился {minutes} мин {seconds} с.")
        else:
            icon = '🔴' if e['level']==2 else '🟠'
            lines.append(f"{icon} {e['title']} с {moscow(e['since'])}. {e['detail']}")
    return '\n'.join(lines)


def save(path, state):
    # Atomic replacement, even when the process is killed between runs.
    with tempfile.NamedTemporaryFile('w',dir=path.parent,delete=False) as out:
        json.dump(state,out,ensure_ascii=False)
        out.flush()
        os.fsync(out.fileno())
    os.replace(out.name,path)


def dispatch(path, state, changes, recipients, send, now, cfg):
    # Bound backlog by incident type. A recovery keeps the start and duration even after a long outage.
    outbox = state.setdefault('outbox',{})
    keys = {hashlib.sha256(str(uid).encode()).hexdigest():uid for uid in recipients}
    for stale in set(outbox)-keys.keys():
        del outbox[stale]
    for key in keys:
        if key not in outbox:
            pending = {name:dict(key=name,**item) for name,item in state.get('active',{}).items() if item.get('level')}
            outbox[key] = dict(pending=pending,after=0,attempt=0)
        box = outbox[key]
        for event in changes:
            box['pending'][event['key']] = event
    save(path,state)
    for key,box in outbox.items():
        if now < box['after'] or not box['pending']:
            continue
        events = sorted(box['pending'].values(),key=lambda e:e['at'])[:12]
        if send(keys[key],message(events)):
            for event in events:
                del box['pending'][event['key']]
            box.update(after=now+cfg['NOTIFY_INTERVAL'],attempt=0)
            print(json.dumps(dict(event='monitor.delivered',count=len(events))))
        else:
            box['attempt'] = min(10,box['attempt']+1)
            box['after'] = now+min(cfg['RETRY_MAX_SECONDS'],30*2**(box['attempt']-1))
            if box['attempt']==1:
                print(json.dumps(dict(event='monitor.delivery_failed')))
        save(path,state)
