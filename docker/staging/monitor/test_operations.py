"""Run the actual shell entry points against disposable local command fixtures."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest


class Operations(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.stage = self.root/'docker/staging'
        self.stage.mkdir(parents=True)
        (self.root/'.staging').touch()
        (self.root/'backups').mkdir()
        source = Path(__file__).resolve().parents[1]
        for name in ('operation.sh','verify.py'):
            shutil.copyfile(source/name,self.stage/name)
        for name in ('backup','release'):
            (self.stage/name).write_text((source/name).read_text().replace('/run/lock/',tmp.name+'/'))
        self.fixture('df','echo "$FREE"')
        self.fixture('docker','echo privateMarker >&2; exit 1')
        self.fixture('compose','''
echo privateMarker >&2
if [[ $1 == exec ]]; then echo 0; exit 0; fi
mkdir "backups/${!#}"
touch "backups/${!#}/database.dump"
cp manifest "backups/${!#}/manifest.json"
''')

    def fixture(self,name,code):
        file = self.stage/name
        file.write_text('#!/bin/bash\n'+code)
        file.chmod(0o700)

    def invoke(self,script,arg,phase,ok=False,free=10**10):
        result = subprocess.run(['bash',self.stage/script,arg],text=True,capture_output=True,
                                env=dict(PATH=str(self.stage)+':'+os.defpath,INVOCATION_ID='test',FREE=str(free)))
        self.assertNotIn('privateMarker',result.stdout+result.stderr)
        self.assertEqual(result.returncode==0,ok)
        start,end = map(json.loads,result.stderr.splitlines())
        self.assertEqual(start['event'],script+'.started')
        self.assertEqual(end['phase'],phase)
        self.assertEqual(end['event'],script+('.completed' if ok else '.failed'))
        self.assertGreaterEqual(end['durationMs'],0)
        return end

    def test_public_export_recognizes_current_migration_only_after_review(self):
        root = Path(__file__).resolve().parents[3]
        current = max(p.stem for p in (root/'backend/migrations').iterdir() if p.suffix in ('.sql','.mjs'))
        sql = (root/'docker/demo/public.sql').read_text()
        guard, _, cleanup = sql.partition("RAISE EXCEPTION 'Unexpected export database or schema'")
        self.assertIn("current_database() <> 'demo_export'",guard)
        self.assertIn("NOT IN (",guard)
        self.assertIn("'"+current+"'",guard)
        self.assertIn("TRUNCATE admin_audit",cleanup)
        self.assertIn("TRUNCATE admin_notifications, admin_invitations",cleanup)

    def test_release_failure(self):
        self.assertEqual(self.invoke('release','goddess:fixture','image')['version'],'goddess:fixture')

    def test_disk_full(self):
        self.invoke('backup','daily','disk_full',free=1)
        self.assertFalse(list((self.root/'backups').iterdir()))

    def test_integrity(self):
        for valid in (False,True):
            checksum = hashlib.sha256(b'' if valid else b'corrupt').hexdigest()
            (self.root/'manifest').write_text(json.dumps(dict(version=1,objects=[],dump=checksum,unfinished=[])))
            if not valid:
                self.invoke('backup','manual','integrity')
                continue
            end = self.invoke('backup','daily','rotation',True)
            self.assertTrue(end['integrity'])
            self.assertGreater(end['bytes'],0)
            self.assertEqual(end['objects'],0)
            self.assertEqual(len(list((self.root/'backups').glob('*/.daily-ok'))),1)
