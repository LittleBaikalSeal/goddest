"""Untrusted feed -> a small allow-list of outbound fields. Never log parse exceptions."""
import base64
import ipaddress
import json
import re
import socket
import uuid
from urllib.parse import parse_qs, unquote, urlsplit

LIMIT = 2 * 1024 * 1024
MAX_NODES = 64


def require(condition):
    if not condition:
        raise ValueError('unsupported value')


def string(value, limit=512):
    require(isinstance(value, str) and 0 < len(value) <= limit and value.isprintable())
    return value


def decode(value):
    return base64.b64decode(value + '=' * (-len(value) % 4), altchars=b'-_', validate=True).decode()


def public_address(host, port):
    # Resolve before handing data to sing-box. Pin a public address, never a service
    # name on a Docker network. Keep the original TLS SNI separately.
    addresses = socket.getaddrinfo(host, port, socket.AF_INET, socket.SOCK_STREAM)
    ips = sorted({item[4][0] for item in addresses})
    for address in ips:
        ip = ipaddress.ip_address(address)
        require(ip.is_global and not ip.is_multicast and not ip.is_reserved)
    own = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        own.connect((ips[0], port))
        require(own.getsockname()[0] not in ips)
    finally:
        own.close()
    return ips[0]


def from_uri(line):
    parsed = urlsplit(line)
    params = parse_qs(parsed.query, max_num_fields=64)

    def option(key, fallback=''):
        return params.get(key, [fallback])[0]

    kind = {'ss': 'shadowsocks', 'hy2': 'hysteria2'}.get(parsed.scheme, parsed.scheme)
    if kind == 'vmess':
        data = json.loads(decode(line.split('://', 1)[1].split('#')[0]))
        return dict(type=kind, server=data['add'], server_port=data['port'], uuid=data['id'],
                    alter_id=data.get('aid', 0), security=data.get('scy', 'auto'),
                    tls=dict(enabled=data.get('tls') == 'tls', server_name=data.get('sni') or data['add']),
                    transport=dict(type=data.get('net', 'tcp'), path=data.get('path'), host=data.get('host')))
    user = unquote(parsed.username or '')
    result = dict(type=kind, server=parsed.hostname, server_port=parsed.port)
    if kind == 'shadowsocks':
        require(not option('plugin'))
        if parsed.password is None:
            method, password = decode(user).split(':', 1)
        else:
            method, password = user, unquote(parsed.password)
        return dict(result, method=method, password=password)
    if kind == 'vless':
        require(option('encryption','none') == 'none')
        result.update(uuid=user, flow=option('flow'))
    elif kind == 'tuic':
        result.update(uuid=user, password=unquote(parsed.password or ''))
    else:
        result.update(password=user)
    security = option('security','none' if kind == 'vless' else 'tls')
    require(security in ('none','tls','reality'))
    require(option('insecure','0') in ('0','false') and option('allowInsecure','0') in ('0','false'))
    if security != 'none':
        tls = dict(enabled=True, server_name=option('sni') or option('peer') or parsed.hostname)
        if option('fp'):
            tls['utls'] = dict(enabled=True, fingerprint=option('fp'))
        if option('alpn'):
            tls['alpn'] = option('alpn').split(',')
        if security == 'reality':
            tls['reality'] = dict(enabled=True, public_key=option('pbk'), short_id=option('sid'))
        result['tls'] = tls
    result['transport'] = dict(type=option('type','tcp'), path=option('path'), host=option('host'),
                               service_name=option('serviceName'))
    if kind == 'hysteria2' and option('obfs'):
        result['obfs'] = dict(type=option('obfs'), password=option('obfs-password'))
    return result


def outbound(raw):
    kind = raw['type']
    require(kind in ('vless','vmess','trojan','hysteria2','tuic','shadowsocks'))
    host = string(raw['server'],253)
    require(re.fullmatch(r'[A-Za-z0-9.-]+',host) and '.' in host)
    port = int(raw['server_port'])
    require(0 < port < 65536)
    item = dict(type=kind, server_port=port)
    if kind in ('vless','vmess','tuic'):
        item['uuid'] = str(uuid.UUID(raw['uuid']))
    if kind in ('trojan','hysteria2','shadowsocks','tuic'):
        item['password'] = string(raw['password'])
    if kind == 'shadowsocks':
        require(not raw.get('plugin') and raw['method'] != 'none')
        item['method'] = string(raw['method'],64)
    if kind == 'vmess':
        item.update(security=string(raw.get('security') or 'auto',32),alter_id=int(raw.get('alter_id') or 0))
    if kind == 'vless' and raw.get('flow'):
        require(raw['flow'] == 'xtls-rprx-vision')
        item['flow'] = raw['flow']
    if kind == 'hysteria2' and raw.get('obfs'):
        require(raw['obfs']['type'] == 'salamander')
        item['obfs'] = dict(type='salamander',password=string(raw['obfs']['password']))
    tls = raw.get('tls') or {}
    if tls.get('enabled') is True:
        require(not tls.get('insecure'))
        server_name = string(tls.get('server_name') or host,253)
        require(re.fullmatch(r'[A-Za-z0-9.-]+',server_name))
        safe = dict(enabled=True,server_name=server_name)
        if tls.get('alpn'):
            require(isinstance(tls['alpn'],list) and set(tls['alpn']) <= {'h2','http/1.1','h3'})
            safe['alpn'] = tls['alpn']
        utls = tls.get('utls') or {}
        reality = tls.get('reality') or {}
        if utls.get('enabled') or reality.get('enabled'):
            safe['utls'] = dict(enabled=True,fingerprint=string(utls.get('fingerprint') or 'chrome',32))
        if reality.get('enabled'):
            key, sid = reality['public_key'], reality.get('short_id','')
            require(re.fullmatch('[a-zA-Z0-9_-]{43}',key) and re.fullmatch('[a-fA-F0-9]{0,16}',sid))
            safe['reality'] = dict(enabled=True,public_key=key,short_id=sid)
        item['tls'] = safe
    elif kind in ('trojan','hysteria2','tuic'):
        raise ValueError('TLS required')
    transport = raw.get('transport') or {}
    mode = transport.get('type','tcp')
    if mode != 'tcp':
        require(mode in ('ws','grpc','httpupgrade','http'))
        clean = dict(type=mode)
        if mode == 'grpc':
            clean['service_name'] = string(transport.get('service_name') or transport.get('path') or '/',256)
        else:
            clean['path'] = string(transport.get('path') or '/',1024)
            require(clean['path'].startswith('/'))
            header = transport.get('host') or (transport.get('headers') or {}).get('Host')
            if header:
                domain = string(header[0] if isinstance(header,list) else header,253)
                if mode == 'ws':
                    clean['headers'] = {'Host':domain}
                else:
                    clean['host'] = domain
        item['transport'] = clean
    item['server'] = public_address(host,port)
    return item


def parse(data):
    require(0 < len(data) <= LIMIT)
    body = data.decode('utf-8-sig').strip()
    if body.startswith(('{','[')):
        docs = json.loads(body)
        if isinstance(docs,dict):
            docs = [docs]
        entries = [item for doc in docs if isinstance(doc,dict) for item in doc.get('outbounds',[])]
    else:
        if '://' not in body:
            body = decode(''.join(body.split()))
        entries = [line.strip() for line in body.splitlines() if '://' in line and not line.startswith('#')]
    require(0 < len(entries) <= 1024)
    unique = {}
    for entry in entries:
        try:
            item = outbound(from_uri(entry) if isinstance(entry,str) else entry)
            unique[json.dumps(item,sort_keys=True)] = item
        except (ValueError,TypeError,KeyError,AttributeError,OSError,IndexError,OverflowError):
            continue
    require(0 < len(unique) <= MAX_NODES)
    return [dict(unique[key],tag=f'node-{i:03d}') for i,key in enumerate(sorted(unique),1)]
