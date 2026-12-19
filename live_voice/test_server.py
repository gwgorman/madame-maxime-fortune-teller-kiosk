import importlib.util
import json
from pathlib import Path
import sys
import threading
import unittest
from http.client import HTTPConnection
from unittest.mock import Mock, patch
from types import SimpleNamespace

# No network library or key is needed to verify local HTTP access controls.
sys.modules.setdefault('requests', Mock())
spec = importlib.util.spec_from_file_location('voice_server', Path(__file__).with_name('server.py'))
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)

class LocalHTTPTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.http = s.ThreadingHTTPServer(('127.0.0.1', 0), s.Handler)
        threading.Thread(target=cls.http.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.http.shutdown()
        cls.http.server_close()

    def call(self, path, method='GET', body=None, host='127.0.0.1:8792', origin=None):
        c = HTTPConnection('127.0.0.1', self.http.server_port)
        headers = {'Host': host, 'Content-Type': 'application/json'}
        if origin:
            headers['Origin'] = origin
        c.request(method, path, json.dumps(body) if body is not None else None, headers)
        r = c.getresponse()
        result = r.status, r.read()
        c.close()
        return result

    def test_off_host_blocked(self):
        self.assertEqual(self.call('/api/status', host='attacker.example')[0], 403)

    def test_cross_origin_action_blocked(self):
        self.assertEqual(self.call('/api/prepare', 'POST', {}, origin='https://attacker.example')[0], 403)

    def test_missing_origin_action_blocked(self):
        self.assertEqual(self.call('/api/prepare', 'POST', {})[0], 403)

    def test_invalid_sdp_rejected_before_provider(self):
        self.assertEqual(self.call('/api/session', 'POST', {'sdp': 'not sdp'}, origin='http://127.0.0.1:8792')[0], 400)

    def test_expired_lease_cannot_open_provider_session(self):
        with self.assertRaisesRegex(RuntimeError, 'expired'):
            s.voice.connect('old-lease', 'v=0\r\n')

    def test_snapshot_requires_active_lease_and_is_bounded(self):
        v = s.Voice()
        with patch.object(s.subprocess, 'run') as capture:
            with self.assertRaisesRegex(RuntimeError, 'Start a reading'):
                v.snapshot('invalid')
            capture.assert_not_called()
            v.lease, v.call = 'test', 'call'
            capture.return_value.stdout = b'\xff\xd8sample'
            for _ in range(3):
                self.assertEqual(v.snapshot('test'), b'\xff\xd8sample')
            with self.assertRaisesRegex(RuntimeError, 'limit'):
                v.snapshot('test')

    def test_interruption_uses_sensitive_vad_without_stacked_noise_filter(self):
        cfg = s.session_config()['audio']['input']
        self.assertEqual(cfg['turn_detection']['type'], 'server_vad')
        self.assertLess(cfg['turn_detection']['threshold'], .5)
        self.assertFalse(cfg['turn_detection']['interrupt_response'])
        self.assertFalse(cfg['turn_detection']['create_response'])
        self.assertGreaterEqual(cfg['turn_detection']['silence_duration_ms'], 1000)
        self.assertEqual(cfg['turn_detection']['prefix_padding_ms'], 800)
        self.assertIsNone(cfg['noise_reduction'])

    def test_asr_channel_is_owned_and_released_with_audio_lease(self):
        def fake(*args, **kwargs):
            return SimpleNamespace(returncode=0, stdout='42' if args[:2] == ('pactl', 'load-module') else s.SOURCE + '\n' + s.SINK)
        v = s.Voice()
        with patch.object(s, 'key', return_value='test-only'), patch.object(s, 'run', side_effect=fake) as run, patch.object(s.subprocess, 'Popen') as popen:
            popen.return_value.poll.return_value = None
            lease = v.prepare()
            self.assertTrue(v.valid(lease))
            loaded = next(c.args for c in run.call_args_list if c.args[:2] == ('pactl', 'load-module'))
            self.assertIn('module-pipe-source', loaded)
            self.assertIn('rate=48000', loaded)
            self.assertIn('pan=mono|c0=c1', popen.call_args.args[0])
            self.assertEqual(v.remap, '42')
            v.stop(lease)
            self.assertFalse(v.lease)
            self.assertIsNone(v.remap)
            self.assertIsNone(v.bridge)
            popen.return_value.terminate.assert_called_once()
            run.assert_any_call('pactl', 'unload-module', '42', check=False)
            run.assert_any_call('systemctl', '--user', 'start', 'madame-maxime-speech.service', check=False)

    def test_party_script_and_dismissal_tool_are_available(self):
        code, body = self.call('/party.js')
        self.assertEqual(code, 200)
        self.assertIn(b'class PartyFlow', body)
        tool = s.session_config()['tools'][0]
        self.assertEqual(tool['name'], 'dismiss_guest')
        self.assertEqual(tool['parameters']['properties'], {})
        self.assertEqual(self.call('/fortune.js')[0], 200)
        self.assertEqual({t['name'] for t in s.session_config()['tools']}, {'dismiss_guest', 'show_question', 'reveal_fortune'})

    def test_no_key_or_private_context_in_public_config(self):
        code, body = self.call('/api/status')
        self.assertEqual(code, 200)
        self.assertEqual(set(json.loads(body)), {'active', 'model', 'metrics'})
        self.assertNotIn('Bearer', body.decode())

if __name__ == '__main__':
    unittest.main()
