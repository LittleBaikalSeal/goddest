"""Build a demo restore set from a trusted local backup, without connecting to dev."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time

os.umask(0o077)
source, target = map(Path, sys.argv[1:])
manifest = json.loads((source / 'manifest.json').read_text())


def verify(path, expected):
    with path.open('rb') as file:
        digest = hashlib.sha256()
        for block in iter(lambda: file.read(1024 * 1024), b''):
            digest.update(block)
        if digest.hexdigest() != expected:
            raise ValueError(f'Checksum failed: {path.name}')


verify(source / 'database.dump', manifest['dump'])
variants = {item['sha'] for item in manifest['objects'] if item['key'].startswith('variants/')}
target.mkdir()
image = next(line.split()[1] for line in Path('compose.yaml').read_text().splitlines()
             if line.strip().startswith('image: postgres:17.'))
container = subprocess.check_output([
    'docker', 'run', '--rm', '-d', '--network', 'none', '--tmpfs', '/var/lib/postgresql/data',
    '-e', 'POSTGRES_HOST_AUTH_METHOD=trust', '-e', 'POSTGRES_DB=demo_export', image
], text=True).strip()
run = ['docker', 'exec', '-i', container]
psql = run + ['psql', '-XqAt', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'demo_export']
try:
    for _ in range(60):
        if subprocess.run(run + ['pg_isready', '-q', '-h', '127.0.0.1', '-U', 'postgres']).returncode == 0:
            break
        time.sleep(0.5)
    else:
        raise TimeoutError('Temporary PostgreSQL did not start')
    subprocess.run(psql, input=b'CREATE ROLE goddess_app; CREATE ROLE goddess_migrator; CREATE ROLE goddess_backup;', check=True)
    with (source / 'database.dump').open('rb') as dump:
        subprocess.run(run + ['pg_restore', '-U', 'postgres', '-d', 'demo_export', '--exit-on-error'], stdin=dump, check=True)
    with Path(__file__).with_name('public.sql').open('rb') as sql:
        objects = json.loads(subprocess.check_output(psql, stdin=sql))
    with (target / 'database.dump').open('xb') as dump:
        subprocess.run(run + ['pg_dump', '-U', 'postgres', '-Fc', '--no-comments', 'demo_export'], stdout=dump, check=True)
finally:
    subprocess.run(['docker', 'stop', container], check=True, stdout=subprocess.DEVNULL)

for sha in {item['sha'] for item in objects}:
    if sha not in variants or len(sha) != 64 or any(c not in '0123456789abcdef' for c in sha):
        raise ValueError('Missing public variant')
    shutil.copyfile(source / sha, target / sha)
    verify(target / sha, sha)
digest = hashlib.sha256((target / 'database.dump').read_bytes()).hexdigest()
(target / 'manifest.json').write_text(json.dumps(dict(version=1, dump=digest, objects=objects, unfinished=[])))
print(f'Verified {len(objects)} object keys in {target}')
