"""Offline regression checks. Never read or modify the deployed subscription."""
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch, call

import update as manager


class UpdateTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        paths = patch.multiple(manager, LIVE=root/'live', SOURCE=root/'source', PREVIOUS=root/'previous')
        paths.start()
        self.addCleanup(paths.stop)
        self.old = manager.configuration([dict(tag='fixture')])
        self.new = manager.configuration([dict(tag='candidate')])
        manager.LIVE.write_bytes(self.old)
        manager.SOURCE.write_text('old\n')

    def test_status_is_read_only(self):
        root = manager.LIVE.parent
        (root/'.staging').touch()
        with patch.multiple(manager, ROOT=root, STATE=root/'absent'), \
                patch.object(manager.os,'geteuid',return_value=0), patch.object(manager.os,'chdir'), \
                patch.object(manager.os,'umask'), patch.object(manager,'running',return_value='fixture'), \
                patch.object(manager,'probe') as probe, patch.object(Path,'chmod') as chmod:
            manager.main(['--status'])
            probe.assert_called_once_with('fixture')
            chmod.assert_not_called()
            self.assertFalse(manager.STATE.exists())

    def test_scoped_listener_and_urltest(self):
        config = json.loads(self.old)
        self.assertNotIn('experimental', config)
        self.assertEqual(len(config['inbounds']), 1)
        self.assertEqual(config['inbounds'][0]['type'], 'socks')
        group = config['outbounds'][0]
        self.assertEqual(group['url'], 'https://api.telegram.org/')
        self.assertEqual(group['interval'], '60s')
        self.assertTrue(group['interrupt_exist_connections'])
        allowed, fallback = config['route']['rules']
        self.assertEqual(allowed['domain'], ['api.telegram.org'])
        self.assertEqual(allowed['port'], [443])
        self.assertEqual(fallback, {'action': 'reject'})

    @patch.object(manager, 'command')
    @patch.object(manager, 'running', return_value='fixture')
    @patch.object(manager, 'wait_ready')
    def test_no_restart_if_only_source_changed(self, ready, running, command):
        manager.update('old', self.old)
        self.assertFalse(manager.PREVIOUS.exists())
        manager.update('new', self.old)
        self.assertEqual(manager.SOURCE.read_text(), 'new\n')
        self.assertEqual(manager.PREVIOUS.stat().st_mode & 0o777, 0o600)
        self.assertEqual(json.loads(manager.PREVIOUS.read_bytes())['url'], 'old')
        self.assertEqual(ready.call_count, 2)
        command.assert_not_called()

    @patch.object(manager, 'command')
    @patch.object(manager, 'running', side_effect=['new', 'old'])
    @patch.object(manager, 'wait_ready', side_effect=[RuntimeError('test outage'), None])
    @patch.object(manager.os, 'fchown')
    def test_failed_activation_restores_both_files(self, chown, ready, running, command):
        with self.assertRaises(RuntimeError):
            manager.update('new', self.new)
        self.assertEqual(manager.SOURCE.read_text(), 'old\n')
        self.assertEqual(manager.LIVE.read_bytes(), self.old)
        self.assertEqual(manager.LIVE.stat().st_mode & 0o777, 0o400)
        self.assertEqual(ready.call_args_list, [call('new'), call('old')])
        self.assertEqual(command.call_count, 2)
        for args in command.call_args_list:
            self.assertEqual(args.args[-1], 'telegram-proxy')
            self.assertIn('--no-deps', args.args)

    @patch.object(manager, 'namespace', return_value=[])
    @patch.object(manager, 'command')
    def test_status_checks_telegram_redirect(self, command, namespace):
        for response in (b'HTTP/1.1 200 OK', b'HTTP/1.1 302 Found\r\nLocation: https://example.invalid'):
            command.return_value = response
            with self.assertRaises(ValueError):
                manager.probe('fixture')
        command.return_value = b'HTTP/1.1 302 Found\r\nLocation: https://core.telegram.org/bots'
        manager.probe('fixture')
        self.assertIn('--head', command.call_args.args)
        self.assertIn('--socks5-hostname', command.call_args.args)


if __name__ == '__main__':
    unittest.main()
