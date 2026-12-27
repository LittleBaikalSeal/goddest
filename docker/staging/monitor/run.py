#!/usr/bin/python3
import fcntl
import json
import os
from pathlib import Path
import re
import sys
import time

from incidents import dispatch, moscow, rules, settings, transitions
from probes import ROOT, collect, send

STATE = Path('/var/lib/goddess-monitor/state.json')


def recipients(env):
    if env.get('ALERTS_ENABLED','0') == '0':
        return []
    value = env.get('TECH_TELEGRAM_IDS','')
    if env['ALERTS_ENABLED'] != '1' or not re.fullmatch(r'[1-9]\d{0,15}(,[1-9]\d{0,15}){0,2}',value):
        raise ValueError('TECH_TELEGRAM_IDS')
    return sorted(set(map(int,value.split(','))))


def main(args):
    os.umask(0o077)
    if not (ROOT/'.staging').is_file() or args not in ([],['--check'],['--test']):
        raise ValueError('Not staging or invalid arguments')
    cfg = settings(os.environ)
    now = int(time.time())
    host = os.environ['MONITOR_HOST']
    users = recipients(os.environ)
    snapshot = collect(now,host)
    proxy = (snapshot['containers'] or {}).get('telegram-proxy',{})
    def notify(uid,text):
        return bool(snapshot['proxy'] and send(uid,text,proxy['id']))
    if args == ['--test']:
        if not users or not all(notify(uid,'Богиня · Проверка уведомлений · '+moscow(now)+' МСК') for uid in users):
            raise RuntimeError('Test delivery unavailable')
        print('{"event":"monitor.test_delivered"}')
        return
    state = json.loads(STATE.read_text()) if STATE.exists() else {}
    checks = rules(state,snapshot,now,cfg)
    changes = transitions(state,checks,now)
    if args == ['--check']:
        if snapshot['containers'] is not None:
            snapshot['containers'] = {name:{k:item[k] for k in ('running','healthy','restarts')}
                                      for name,item in snapshot['containers'].items()}
        print(json.dumps(dict(event='monitor.check',at=moscow(now),alertsEnabled=bool(users),
                              problems=[k for k,v in checks.items() if v.level],
                              pending=sum(len(b['pending']) for b in state.get('outbox',{}).values()),
                              **snapshot),ensure_ascii=False))
        return
    for change in changes:
        print(json.dumps(dict(event='monitor.problem' if change['level'] else 'monitor.recovered',
                              check=change['key'],severity=change['level'],durationMs=(now-change['since'])*1000)))
    if snapshot['proxy'] and state.get('health',{}).get('proxy') is False:
        for box in state.get('outbox',{}).values():
            if box['attempt']:
                box['after'] = now
    for key in ('proxy','live','ready','postgres','minio'):
        if state.setdefault('health',{}).get(key) != snapshot[key]:
            print(json.dumps(dict(event='monitor.availability',check=key,available=snapshot[key])))
            state['health'][key] = snapshot[key]
    dispatch(STATE,state,changes,users,notify,now,cfg)


if __name__ == '__main__':
    try:
        # systemd serializes timer invocations. Protect manual writers as well.
        if len(sys.argv)==1:
            directory = os.open(STATE.parent,os.O_RDONLY)
            fcntl.flock(directory,fcntl.LOCK_EX|fcntl.LOCK_NB)
        main(sys.argv[1:])
    except Exception:
        print('{"event":"monitor.failed"}',file=sys.stderr)
        sys.exit(1)
