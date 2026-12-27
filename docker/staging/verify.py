"""Verify a trusted project backup after creation or transport."""
import hashlib
import json
from pathlib import Path
import re
import sys

root = Path(sys.argv[1])
data = json.loads((root / 'manifest.json').read_text())
objects = data['objects']
if data['version'] != 1 or len({o['key'] for o in objects}) != len(objects):
    raise ValueError('Invalid inventory')


def verify(name, expected):
    if not re.fullmatch('[a-f0-9]{64}', expected):
        raise ValueError('Invalid digest')
    with (root / name).open('rb') as file:
        digest = hashlib.sha256()
        for block in iter(lambda: file.read(1024 * 1024), b''):
            digest.update(block)
        if digest.hexdigest() != expected:
            raise ValueError('Backup checksum mismatch')


verify('database.dump', data['dump'])
for sha in {item['sha'] for item in objects}:
    verify(sha, sha)
if sys.argv[2:] == ['--count']:
    print(len(objects))
    sys.exit(0)
if data['unfinished']:
    print(f"Unfinished objects excluded by the archive format: {len(data['unfinished'])}")
print(f"Verified database and {len(objects)} object keys")
