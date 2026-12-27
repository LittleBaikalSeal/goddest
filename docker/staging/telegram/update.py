#!/usr/bin/python3
"""Root-only, local updater. Never print HTTP errors, Docker diagnostics or feed fields."""
import fcntl
import http.client
import json
import os
from pathlib import Path
import re
import socket
import subprocess
import sys
import tempfile
import time
from urllib.parse import urlsplit

from subscription import LIMIT, parse, public_address, require

ROOT = Path(__file__).resolve().parents[3]
STATE = Path('/etc/goddess-telegram')
LIVE = STATE/'live'/'config.json'
SOURCE = STATE/'subscription'
PREVIOUS = STATE/'previous.json'
OVERLAY = ROOT/'docker/staging/sing-box.yaml'
IMAGE = re.search(r'^    image: (ghcr.io/sagernet/sing-box:v[\d.]+@sha256:[a-f0-9]{64})$',OVERLAY.read_text(),re.M)[1]
BRIDGE = '172.30.11.3'
TARGET = 'https://api.telegram.org/'
COMPOSE = ['docker','compose','--env-file','.env','-p','goddess-staging','-f','compose.yaml',
           '-f','compose.staging.yaml','-f',str(OVERLAY)]
PROXY = 'telegram-proxy'
PHASE = 'setup'


def event(name, **counts):
    print(json.dumps(dict(event='subscription.'+name, **counts)), flush=True)


def stage(name):
    global PHASE
    PHASE = name


def command(*args, timeout=40):
    result = subprocess.run(args,check=True,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,
                            stderr=subprocess.DEVNULL,timeout=timeout)
    return result.stdout.strip()


def atomic(path, content, mount=False):
    with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as f:
        try:
            f.write(content)
            f.flush()
            if mount:
                os.fchmod(f.fileno(),0o400)
                os.fchown(f.fileno(),65532,65532)
            os.fsync(f.fileno())
            os.replace(f.name,path)
        except BaseException:
            Path(f.name).unlink(missing_ok=True)
            raise


def download(url):
    require(url.isascii() and len(url)<=8192 and all(32<ord(c)<127 for c in url))
    parsed = urlsplit(url)
    require(parsed.scheme=='https' and parsed.hostname and not parsed.username and not parsed.password)
    port = parsed.port or 443
    address = public_address(parsed.hostname,port)
    # Pin DNS for this request, keep certificate verification for the original hostname.
    client = http.client.HTTPSConnection(parsed.hostname,port,timeout=20)
    client._create_connection = lambda *a,**kw: socket.create_connection((address,port),timeout=20)
    try:
        path = (parsed.path or '/') + ('?'+parsed.query if parsed.query else '')
        client.request('GET',path,headers={'User-Agent':'sing-box/1.14.11','Accept-Encoding':'identity'})
        response = client.getresponse()
        require(response.status == 200)
        return response.read(LIMIT+1)
    finally:
        client.close()


def configuration(nodes, trial=False):
    require(bool(nodes))
    listener = '127.0.0.1' if trial else BRIDGE
    group = dict(type='urltest',tag='telegram',outbounds=[n['tag'] for n in nodes],
                 url=TARGET,interval='60s',tolerance=100,idle_timeout='30m',interrupt_exist_connections=True)
    rule = dict(domain=['api.telegram.org'],port=[443],network='tcp',action='route',outbound='telegram')
    result = dict(log=dict(disabled=True),
                  inbounds=[dict(type='socks',tag='bot',listen=listener,listen_port=1080)],
                  outbounds=[group,*nodes],
                  route=dict(rules=[rule,dict(action='reject')],final='telegram'))
    if trial:
        # Only the disposable container exposes diagnostics, only on its own loopback.
        result['experimental'] = dict(clash_api=dict(external_controller='127.0.0.1:9090'))
    return json.dumps(result,sort_keys=True,separators=(',',':')).encode()


def sandbox(path, check=False):
    network = 'none' if check else 'goddess-staging_outbound'
    return command('docker','run','--rm',*([] if check else ['-d']),'--network',network,
                   '--log-driver','none','--read-only','--cap-drop=ALL','--security-opt','no-new-privileges',
                   '--user','65532:65532','--memory','192m','--cpus','0.4','--pids-limit','64',
                   '-e','GOMEMLIMIT=128MiB','-e','GOMAXPROCS=2','-v',f'{path}:/candidate.json:ro',
                   IMAGE,'check' if check else 'run','-c','/candidate.json').decode()


def namespace(cid):
    # The monitor revalidates the namespace for the probe and each recipient.
    pid = command('docker','inspect','--format','{{.State.Pid}}',cid,timeout=2).decode()
    require(pid.isdecimal() and int(pid)>1)
    return ['nsenter','-t',pid,'-n','curl','-q','--silent','--max-time','10']


def probe(cid, trial=False):
    addr = '127.0.0.1' if trial else BRIDGE
    headers = command(*namespace(cid),'--noproxy','','--socks5-hostname',addr+':1080',
                      '--head','--http1.1',TARGET,timeout=13).lower().splitlines()
    require(headers[0].startswith(b'http/1.1 302 ') and b'location: https://core.telegram.org/bots' in headers)


def selection(cid):
    data = json.loads(command(*namespace(cid),'--noproxy','*','http://127.0.0.1:9090/proxies'))['proxies']
    group = data['telegram']
    available = [name for name in group['all'] if data[name]['history'] and data[name]['history'][-1]['delay']>0]
    return group['now'],available


def wait_ready(cid,trial=False):
    deadline = time.monotonic()+70
    while time.monotonic()<deadline:
        try:
            if trial:
                chosen,available = selection(cid)
                require(chosen in available)
            probe(cid,trial)
            if trial:
                return len(available)
            return
        except (ValueError,KeyError,IndexError,subprocess.SubprocessError):
            time.sleep(2)
    raise RuntimeError('unavailable')


def validated(nodes):
    with tempfile.TemporaryDirectory(dir=STATE) as folder:
        path = Path(folder)/'check.json'

        def check(batch):
            atomic(path,configuration(batch),True)
            sandbox(path,True)

        stage('sing-box check')
        try:
            check(nodes)
        except subprocess.CalledProcessError:
            valid=[]
            for item in nodes:
                try:
                    check([item])
                    valid.append(item)
                except subprocess.CalledProcessError:
                    pass
            nodes=valid
            check(nodes)
        stage('Telegram URLTest')
        atomic(path,configuration(nodes,True),True)
        cid=sandbox(path)
        try:
            # Give the parallel URL tests a chance to finish before counting.
            time.sleep(12)
            count=wait_ready(cid,True)
            event('validated',compatible=len(nodes),available=count)
        finally:
            command('docker','stop','-t','3',cid)
    return configuration(nodes)


def running():
    cid=command(*COMPOSE,'ps','-q',PROXY).decode()
    require(re.fullmatch('[a-f0-9]{12,64}',cid))
    return cid


def apply_config(data):
    atomic(LIVE,data,True)
    command(*COMPOSE,'up','-d','--no-deps','--no-build','--force-recreate',PROXY,timeout=90)
    wait_ready(running())


def update(url, data):
    old=LIVE.read_bytes() if LIVE.exists() else None
    old_source=SOURCE.read_text().strip() if SOURCE.exists() else None
    changed=old!=data
    stage('activation')
    if not changed:
        wait_ready(running())
    if not changed and old_source==url:
        event('unchanged')
        return
    if old and old_source:
        atomic(PREVIOUS,json.dumps(dict(url=old_source,config=json.loads(old))).encode())
    try:
        if changed:
            apply_config(data)
        atomic(SOURCE,(url+'\n').encode())
    except BaseException:
        stage('rollback')
        event('rollback_started')
        if changed and old:
            apply_config(old)
        elif changed:
            command(*COMPOSE,'stop',PROXY)
            LIVE.unlink(missing_ok=True)
        event('rolled_back')
        stage('activation')
        raise
    event('applied' if changed else 'source_replaced')


def main(args):
    os.umask(0o077)
    os.chdir(ROOT)
    require(os.geteuid()==0 and (ROOT/'.staging').is_file())
    if args == ['--status']:
        stage('live Telegram TLS')
        probe(running())
        event('telegram_available')
        return
    STATE.mkdir(mode=0o700,exist_ok=True)
    require(STATE.stat().st_uid==0 and STATE.stat().st_mode & 0o077 == 0)
    LIVE.parent.mkdir(exist_ok=True)
    LIVE.parent.chmod(0o755)
    with (STATE/'lock').open('w') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX | fcntl.LOCK_NB)
        if args == ['--rollback']:
            stage('previous settings')
            old=json.loads(PREVIOUS.read_bytes())
            update(old['url'],validated(old['config']['outbounds'][1:]))
            return
        require(args in ([],['--replace']))
        stage('subscription')
        url=sys.stdin.read(8193).strip() if args else SOURCE.read_text().strip()
        body=download(url)
        stage('feed conversion')
        nodes=parse(body)
        update(url,validated(nodes))


if __name__=='__main__':
    started = time.monotonic()
    try:
        main(sys.argv[1:])
        event('completed',durationMs=round((time.monotonic()-started)*1000))
    except Exception:
        event('failed',phase=PHASE,durationMs=round((time.monotonic()-started)*1000))
        sys.exit(1)
