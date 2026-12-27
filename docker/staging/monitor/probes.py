"""One bounded sample. Docker metadata excludes environment, mounts, commands and health logs."""
from datetime import datetime
import fcntl
import json
import os
from pathlib import Path
import re
import signal
import socket
import ssl
import subprocess
import sys
import time

from incidents import SERVICES

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0,str(HERE.parent/'telegram'))
import update as telegram

QUEUE = (HERE/'queue.sql').read_text()
PROJECT = 'goddess-staging'
FORMAT = ('{{.Id}} {{index .Config.Labels "com.docker.compose.service"}} {{.RestartCount}} '
          '{{.State.Running}} {{with index .State "Health"}}{{.Status}}{{else}}none{{end}} {{.State.Pid}} {{.Created}}')


def call(*args,timeout=2):
    return telegram.command(*args,timeout=timeout).decode()


def attempt(fn, fallback=None):
    try:
        return fn()
    except (OSError,ValueError,KeyError,IndexError,subprocess.SubprocessError):
        return fallback


def created_at(value):
    # Docker uses RFC3339 with nanoseconds. Python 3.10 needs an explicit UTC
    # offset and only accepts a subset of fractional second lengths.
    stamp = datetime.fromisoformat(re.sub(r'\.\d+(?=Z|[+-])','',value).replace('Z','+00:00'))
    return int(stamp.timestamp()) if stamp.tzinfo else None


def containers():
    ids = call('docker','ps','-aq','--filter','label=com.docker.compose.project='+PROJECT).split()
    if not ids:
        return {}
    result = {}
    for line in call('docker','inspect','--format',FORMAT,*ids).splitlines():
        cid,name,count,running,health,pid,created = line.split()
        if name in SERVICES and (name not in result or running=='true'):
            result[name] = dict(id=cid,restarts=int(count),running=running=='true',
                                healthy=health=='healthy',pid=int(pid),created=attempt(lambda:created_at(created)))
    return result


def postgres(cid, query):
    return call('docker','exec','-e','PGOPTIONS=-c default_transaction_read_only=on -c statement_timeout=3000',
                cid,'psql','-XAt','-v','ON_ERROR_STOP=1','-U','postgres','-d','goddess','-c',query,timeout=5)


def http(pid, url):
    return call('nsenter','-t',str(pid),'-n','curl','-q','-s','--noproxy','*','--max-time','5',
                '-o','/dev/null','-w','%{http_code}',url, timeout=6)=='200'


def certificate(host, now):
    # The socket timeout alone does not bound DNS or multiple address attempts.
    # create_connection catches OSError (including TimeoutError) and retries.
    class DeadlineReached(Exception):
        pass

    def expired(_signum,_frame):
        raise DeadlineReached()
    previous = signal.signal(signal.SIGALRM,expired)
    try:
        signal.alarm(8)
        with socket.create_connection((host,443),timeout=4) as raw:
            with ssl.create_default_context().wrap_socket(raw,server_hostname=host) as sock:
                return (ssl.cert_time_to_seconds(sock.getpeercert()['notAfter'])-now)/3600
    except DeadlineReached:
        raise TimeoutError() from None
    finally:
        signal.alarm(0)
        signal.signal(signal.SIGALRM,previous)


def maintenance():
    try:
        with open('/run/lock/goddess-release','rb') as lock:
            fcntl.flock(lock,fcntl.LOCK_SH|fcntl.LOCK_NB)
    except FileNotFoundError:
        pass
    except BlockingIOError:
        return True
    return False


def unit_failed(name):
    result = attempt(lambda:call('systemctl','show',name+'.service','-p','Result','--value'))
    timer = attempt(lambda:call('systemctl','is-active',name+'.timer'))
    return result != 'success' or timer != 'active'


def backup_phase():
    # Keep only a fixed stage from our most recent daily run, never journal text.
    lines = call('journalctl','--no-pager','-o','cat','-u','goddess-backup.service','-n','24','-r')
    for line in lines.splitlines():
        if not line.startswith('{'):
            continue
        row = attempt(lambda:json.loads(line))
        if isinstance(row,dict) and row.get('event','') in ('backup.completed','backup.failed','backup.started'):
            if row['event']=='backup.failed' and row.get('phase') in (
                    'lock','inventory','disk_full','snapshot','integrity','pending','rotation'):
                return row['phase']
            break
    return None


def resources(root=ROOT):
    cpu = list(map(int,Path('/proc/stat').read_text().splitlines()[0].split()[1:9]))
    mem = {l.split(':')[0]:int(l.split()[1]) for l in Path('/proc/meminfo').read_text().splitlines()}
    fs = os.statvfs(root)
    return dict(cpu=[sum(cpu),sum(cpu[3:5])],ram=100*mem['MemAvailable']/mem['MemTotal'],
                swap=100*(mem['SwapTotal']-mem['SwapFree'])/max(1,mem['SwapTotal']),
                disk=100*(fs.f_blocks-fs.f_bfree)/(fs.f_blocks-fs.f_bfree+fs.f_bavail),
                free=fs.f_bavail*fs.f_frsize/1024**3,inode=100*(1-fs.f_favail/max(1,fs.f_files)))


def collect(now, host):
    sample = resources()
    markers = (ROOT/'backups').glob('daily-????????-??????/.daily-ok')
    sample.update(backup=max((int(p.stat().st_mtime) for p in markers if p.is_file()),default=0),
                  backup_failed=unit_failed('goddess-backup'),subscription_failed=unit_failed('goddess-subscription'),
                  maintenance=maintenance(),containers=attempt(containers))
    if sample['backup_failed']:
        sample['backup_phase'] = attempt(backup_phase)
    items = sample['containers'] or {}
    def check(name,fn,default=False):
        item = items.get(name)
        return attempt(lambda:fn(item),default) if item and item['running'] and item['pid']>1 else default
    sample['postgres'] = check('postgres',lambda i:postgres(i['id'],'SELECT 1')=='1')
    sample['queue'] = check('postgres',lambda i:list(map(int,postgres(i['id'],QUEUE).split('|'))),None) if sample['postgres'] else None
    sample['minio'] = check('minio',lambda i:http(i['pid'],'http://127.0.0.1:9000/minio/health/ready'))
    sample['live'] = check('app',lambda i:http(i['pid'],'http://127.0.0.1:3001/health'))
    sample['ready'] = check('app',lambda i:http(i['pid'],'http://127.0.0.1:3001/ready'))
    sample['cert'] = attempt(lambda:certificate(host,now))
    sample['poll_age'] = check('bot',lambda i:int(time.time()-int(call('docker','exec',i['id'],'cat','/tmp/polling'))/1000),None)
    sample['proxy'] = check('telegram-proxy',lambda i:telegram.probe(i['id']) is None)
    return sample


def send(uid, text, proxy_id):
    # curl takes the Bot API URL and POST body exclusively via stdin. Never expose them in ps or errors.
    try:
        token = next(line.partition('=')[2].strip().strip('"\'') for line in (ROOT/'.env').read_text().splitlines()
                     if line.startswith('BOT_TOKEN='))
        if not re.fullmatch(r'[0-9]+:[A-Za-z0-9_-]+',token):
            return False
        body = json.dumps(dict(chat_id=uid,text=text),ensure_ascii=False)
        config = 'url = "https://api.telegram.org/bot'+token+'/sendMessage"\ndata = '+json.dumps(body,ensure_ascii=False)+'\n'
        result = subprocess.run([*telegram.namespace(proxy_id),'--noproxy','','--socks5-hostname',
                                 telegram.BRIDGE+':1080','-H','Content-Type: application/json','--config','-'],
                                input=config.encode(),stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=11,check=True)
        return json.loads(result.stdout).get('ok') is True
    except (OSError,StopIteration,ValueError,AttributeError,subprocess.SubprocessError):
        return False
