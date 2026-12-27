import io
import json
import signal
from contextlib import redirect_stdout
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch, Mock

from incidents import SERVICES, settings, rules, transitions, dispatch, moscow, message
from probes import backup_phase, certificate, collect, containers, send, ROOT
from run import recipients

NOW = 1_800_000_000


def healthy():
    return dict(cpu=[1000,700],disk=15,inode=4,free=67,ram=70,swap=0,backup=NOW,
                backup_failed=False,subscription_failed=False,maintenance=False,
                containers={name:dict(id=name,running=True,healthy=True,restarts=0) for name in SERVICES},
                postgres=True,minio=True,live=True,ready=True,cert=110,proxy=True,poll_age=5,queue=[0]*5)


class Incidents(unittest.TestCase):
    def setUp(self):
        self.snap = healthy()
        self.state = {}
        self.cfg = settings({})
        self.assertEqual(self.step(0),[])

    def step(self, elapsed, **values):
        self.snap.update(values)
        now = NOW+elapsed
        return transitions(self.state,rules(self.state,self.snap,now,self.cfg),now)

    def test_examples(self):
        env = dict(row.split('=',1) for row in (ROOT/'docker/staging/monitor.env.example').read_text().splitlines() if '=' in row)
        self.assertEqual(settings(env),self.cfg)
        self.assertEqual(recipients(dict(OWNER_TELEGRAM_IDS='12',TECH_TELEGRAM_IDS='13')),[])
        self.assertEqual(recipients(dict(OWNER_TELEGRAM_IDS='12',TECH_TELEGRAM_IDS='13',ALERTS_ENABLED='1')),[13])
        with self.assertRaises(ValueError):
            recipients(dict(ALERTS_ENABLED='1',OWNER_TELEGRAM_IDS='12'))
        self.assertEqual(moscow(0),'01.01 03:00')

    def test_thresholds(self):
        self.assertFalse(self.step(1,cpu=[2000,720],ram=9))
        self.assertFalse(self.step(300,cpu=[3000,740]))
        self.assertEqual(self.step(301,cpu=[4000,760])[0]['key'],'ram')
        self.assertFalse(self.step(600,cpu=[5000,780]))
        self.assertEqual(self.step(601,cpu=[6000,800])[0]['key'],'cpu')
        self.assertEqual([x['level'] for x in self.step(610,cpu=[7000,1400],ram=50)],[0,0])
        self.assertEqual(self.step(620,disk=80)[0]['level'],1)
        self.assertFalse(self.step(650,disk=89))
        self.assertEqual(self.step(680,disk=90)[0]['level'],2)
        self.assertFalse(self.step(710,disk=95))
        self.assertEqual(self.step(740,disk=79)[0]['level'],0)
        self.assertEqual(self.step(750,inode=91)[0]['level'],2)

    def test_restarts(self):
        item = self.snap['containers']['app']
        item['restarts'] += 2
        self.assertFalse(self.step(20))
        item['restarts'] += 1
        self.assertEqual(self.step(40)[0]['key'],'restart.app')
        self.assertEqual(self.step(621)[0]['level'],0)
        item.update(id='replacement',restarts=0)
        self.assertFalse(self.step(630))

    @patch('probes.call')
    def test_initial_restarts_only_for_known_recent_creation(self,call):
        created = '2027-01-15T08:00:00.123456789Z'
        call.side_effect = ['fresh',f'fresh app 5 true healthy 123 {created}']
        app = containers()['app']
        self.assertEqual(app['created'],NOW)
        self.snap['containers']['app'] = app
        self.assertEqual(self.step(20)[0]['key'],'restart.app')
        self.assertFalse(self.step(50))
        self.assertEqual(self.step(600)[0]['level'],0)
        for i,stamp in enumerate([NOW,NOW+900,None]):
            app.update(id=str(i),created=stamp)
            self.assertFalse(self.step(610+i))

    def test_caddy_broken_upstream_with_valid_tls(self):
        caddy = self.snap['containers']['caddy']
        caddy['healthy'] = False
        self.assertFalse(self.step(1,maintenance=True))
        self.assertFalse(self.step(70,maintenance=False,ready=False))
        self.assertFalse(self.step(80,ready=True))
        self.assertEqual([x['key'] for x in self.step(140)],['caddy'])
        self.assertFalse(self.step(150,ready=False))
        self.assertFalse(self.step(160,ready=True))
        caddy['healthy'] = True
        self.assertEqual(self.step(170)[0]['level'],0)

    def test_subscription_is_independent_of_docker_and_release(self):
        for start,skip in [(10,dict(maintenance=True)),(30,dict(containers=None))]:
            events = self.step(start,subscription_failed=True,**skip)
            self.assertEqual([x['key'] for x in events],['subscription'])
            self.assertEqual(self.step(start+10,subscription_failed=False,maintenance=False)[0]['level'],0)

    def test_no_cascade_or_false_recovery(self):
        self.assertFalse(self.step(1,postgres=False,ready=False))
        self.assertFalse(self.step(60))
        self.assertEqual([e['key'] for e in self.step(61)],['postgres'])
        containers = self.snap['containers']
        self.assertFalse(self.step(70,containers=None))
        self.assertEqual(self.step(135)[0]['key'],'docker')
        changes = self.step(195,containers=containers,postgres=True,ready=True)
        self.assertEqual(len(changes),2)
        self.assertIn('3 мин 14 с',message(changes))
        self.assertFalse(self.step(200,minio=False))
        self.assertEqual(self.step(261)[0]['key'],'minio')

    def test_maintenance(self):
        self.assertFalse(self.step(1,maintenance=True,live=False,poll_age=None))
        self.assertFalse(self.step(200))
        self.assertFalse(self.step(220,maintenance=False,live=True,poll_age=1))
        self.assertFalse(self.step(230,live=False))
        self.assertEqual(self.step(291)[0]['key'],'app')

    def test_backup_queue_and_certificate(self):
        self.assertEqual(self.step(5,backup_failed=True)[0]['key'],'backup')
        self.assertFalse(self.step(10,backup=NOW-27*3600,backup_failed=False))
        self.assertEqual(self.step(20,backup=NOW)[0]['level'],0)
        self.assertEqual(self.step(25,backup=NOW-27*3600)[0]['level'],2)
        self.assertEqual(self.step(30,queue=[1,10,911,1,1600])[0]['key'],'video.failed')
        self.assertFalse(self.step(40))
        self.assertEqual(self.step(60,queue=[1,10,1201,1,1600])[0]['key'],'video.stalled')
        self.assertFalse(self.step(80,queue=[1,10,0,1,301]))
        self.assertEqual(self.step(90,cert=47)[0]['level'],1)
        self.assertEqual(self.step(120,cert=23)[0]['level'],2)
        self.assertEqual(self.step(150,cert=145)[0]['level'],0)

    def test_telegram_downtime_persistence_and_backoff(self):
        self.assertFalse(self.step(0,proxy=False,poll_age=95))
        self.assertFalse(self.step(179))
        events = self.step(181,backup_failed=True)
        self.assertEqual({e['key'] for e in events},{'telegram','backup'})
        delivered = Mock(side_effect=[False,True,True])
        with tempfile.TemporaryDirectory() as d, redirect_stdout(io.StringIO()):
            path = Path(d)/'state.json'
            def flush(t,changes):
                dispatch(path,self.state,changes,[123],delivered,NOW+t,self.cfg)
                self.state = json.loads(path.read_text())
                self.assertEqual(path.stat().st_mode & 0o777,0o600)
            flush(181,events)
            flush(185,self.step(185))
            self.assertEqual(delivered.call_count,1)
            flush(220,self.step(220,proxy=True,poll_age=2))
            self.assertIn('Telegram снова доступен',delivered.call_args.args[1])
            self.assertIn('Ошибка резервного копирования',delivered.call_args.args[1])
            flush(260,self.step(260))
            self.assertEqual(delivered.call_count,2)
            flush(310,self.step(310,backup_failed=False))
            flush(460,self.step(460))
            self.assertEqual(delivered.call_count,3)
            self.assertFalse(self.state['active'])

    @patch('probes.telegram.namespace',return_value=['curl','-q'])
    @patch('probes.subprocess.run')
    def test_credentials_only_on_stdin(self,run,_namespace):
        run.return_value.stdout = b'{"ok":true}'
        with tempfile.TemporaryDirectory() as d,patch('probes.ROOT',Path(d)):
            Path(d,'.env').write_text('BOT_TOKEN=1234:fixture\n')
            self.assertTrue(send(1,'тест','fixture'))
        self.assertNotIn('fixture',str(run.call_args.args))
        self.assertNotIn('тест',str(run.call_args.args))
        self.assertIn('--socks5-hostname',run.call_args.args[0])
        self.assertNotIn('--insecure',run.call_args.args[0])
        self.assertIn(b'1234:fixture',run.call_args.kwargs['input'])

    def test_stalled_polling_uses_last_success(self):
        self.assertFalse(self.step(100,poll_age=100))
        self.assertFalse(self.step(179,poll_age=179))
        self.assertEqual(self.step(181,poll_age=181)[0]['key'],'telegram')
        self.assertIn('3 мин 10 с',message(self.step(190,poll_age=1)))

    def test_dependency_does_not_close_existing_app_incident(self):
        self.step(1,ready=False)
        self.assertEqual(self.step(61)[0]['key'],'app')
        self.assertFalse(self.step(90,postgres=False))
        self.assertEqual(self.step(160)[0]['key'],'postgres')
        self.assertEqual(len(self.step(200,postgres=True,ready=True)),2)

    @patch('run.send')
    @patch('run.collect')
    def test_disabled_and_diagnostic_modes(self, collect, send_message):
        import run
        collect.return_value = healthy()
        collect.return_value.update(disk=99)
        with tempfile.TemporaryDirectory() as d, redirect_stdout(io.StringIO()), \
                patch.multiple(run,ROOT=Path(d),STATE=Path(d)/'state.json'), \
                patch.dict('os.environ',dict(ALERTS_ENABLED='0',MONITOR_HOST='localhost',TECH_TELEGRAM_IDS='12')), \
                patch('run.os.umask'):
            (Path(d)/'.staging').touch()
            run.main([])
            saved = run.STATE.read_bytes()
            self.assertIn('disk',json.loads(saved)['active'])
            with self.assertRaises(RuntimeError):
                run.main(['--test'])
            with patch.dict('os.environ',dict(ALERTS_ENABLED='1')):
                run.main(['--check'])
            send_message.assert_not_called()
            self.assertEqual(run.STATE.read_bytes(),saved)

    @patch('probes.call')
    def test_backup_reason_is_allowlisted(self,call):
        call.return_value = 'privateMarker\n{"event":"backup.failed","phase":"privateMarker"}'
        self.assertIsNone(backup_phase())
        call.return_value = '{"event":"backup.failed","phase":"disk_full","raw":"privateMarker"}'
        result = message(self.step(30,backup_failed=True,backup_phase=backup_phase()))
        self.assertIn('Недостаточно свободного места',result)
        self.assertNotIn('privateMarker',result)

    @patch('run.send',return_value=True)
    @patch('run.collect')
    def test_backend_outage_while_telegram_offline(self,collect,delivery):
        import run
        snapshot = healthy()
        snapshot.update(live=False,ready=False,proxy=False,poll_age=None)
        collect.return_value = snapshot
        with tempfile.TemporaryDirectory() as d, redirect_stdout(io.StringIO()), \
                patch.multiple(run,ROOT=Path(d),STATE=Path(d)/'state.json'), \
                patch.dict('os.environ',dict(ALERTS_ENABLED='1',MONITOR_HOST='localhost',TECH_TELEGRAM_IDS='12')), \
                patch('run.os.umask'), patch('run.time.time') as clock:
            (Path(d)/'.staging').touch()
            def tick(t,**values):
                snapshot.update(values)
                clock.return_value=NOW+t
                run.main([])
                return json.loads(run.STATE.read_text())
            tick(0)
            tick(65)
            state = tick(190)
            delivery.assert_not_called()
            self.assertEqual(len(next(iter(state['outbox'].values()))['pending']),2)
            tick(195,proxy=True,poll_age=1)
            delivery.assert_called_once()
            uid,body,cid = delivery.call_args.args
            self.assertEqual((uid,cid),(12,'telegram-proxy'))
            self.assertIn('Backend недоступен',body)
            self.assertIn('Telegram снова доступен',body)
            tick(260)
            delivery.assert_called_once()
            tick(300,live=True,ready=True)
            self.assertIn('Backend снова доступен',delivery.call_args.args[1])
            self.assertEqual(delivery.call_count,2)

    @patch('probes.telegram.namespace',return_value=['curl','-q'])
    @patch('probes.subprocess.run')
    def test_telegram_failure_response_stays_private(self,run,_namespace):
        run.return_value.stdout = b'{"ok":false,"description":"privateMarker"}'
        with tempfile.TemporaryDirectory() as d,patch('probes.ROOT',Path(d)),redirect_stdout(io.StringIO()) as out:
            Path(d,'.env').write_text('BOT_TOKEN=1234:fixture\n')
            self.assertFalse(send(1,'тест','fixture'))
            self.assertEqual(out.getvalue(),'')

    @patch('probes.socket.create_connection')
    def test_certificate_deadline_restores_handler(self,connect):
        previous = signal.getsignal(signal.SIGALRM)
        connect.side_effect = lambda *a,**kw: signal.raise_signal(signal.SIGALRM)
        with self.assertRaises(TimeoutError):
            certificate('example.invalid',NOW)
        self.assertEqual(signal.getsignal(signal.SIGALRM),previous)

    @patch('probes.maintenance',return_value=False)
    @patch('probes.resources',return_value={})
    @patch('probes.signal.alarm')
    @patch('probes.socket.create_connection',side_effect=TimeoutError)
    @patch('probes.subprocess.run')
    def test_time_budget_including_three_recipients(self,execute,_connect,alarm,_resources,_maintenance):
        # Exercise every sequential wait, including journal diagnostics on backup failure.
        def respond(args,**kwargs):
            if args[0]=='systemctl': data = b'failed'
            elif args[0]=='journalctl': data = b''
            elif args[0]=='docker' and args[1]=='ps': data = b'fixture'
            elif args[0]=='docker' and args[1]=='inspect':
                if args[3]=='{{.State.Pid}}': data = b'123'
                else:
                    data = '\n'.join(f'id-{name} {name} 0 true healthy 123 2027-01-15T08:00:00Z'
                                     for name in SERVICES).encode()
            elif args[-1]=='/tmp/polling': data = str(NOW*1000).encode()
            elif 'psql' in args: data = b'1' if args[-1]=='SELECT 1' else b'0|0|0|0|0'
            elif '--head' in args: data = b'HTTP/1.1 302 Found\r\nLocation: https://core.telegram.org/bots'
            elif '--config' in args: data = b'{"ok":true}'
            else: data = b'200'
            return Mock(stdout=data)
        execute.side_effect = respond
        with tempfile.TemporaryDirectory() as d,patch('probes.ROOT',Path(d)):
            Path(d,'.env').write_text('BOT_TOKEN=1234:fixture\n')
            sample = collect(NOW,'example.invalid')
            self.assertTrue(sample['proxy'] and sample['backup_failed'])
            self.assertEqual(sample['queue'],[0]*5)
            for uid in (1,2,3):
                self.assertTrue(send(uid,'тест','id-telegram-proxy'))
        seconds = sum(c.kwargs['timeout'] for c in execute.call_args_list) + alarm.call_args_list[0].args[0]
        self.assertLessEqual(seconds,110)  # TimeoutStartSec=120s, leave time for startup and state writes.
