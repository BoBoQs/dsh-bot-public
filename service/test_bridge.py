import http.client
import json
import os
from pathlib import Path
import tempfile
import threading
import unittest
from unittest.mock import patch
import http.server

from dsh_bridge import Bridge, BridgeError, handler_for


class BridgeTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        html = Path(self.tmp.name) / 'index.html'
        html.write_text('<!doctype html><title>DSH</title>')
        self.bridge = Bridge(Path(self.tmp.name) / 'state', html)

    def tearDown(self):
        self.tmp.cleanup()

    def workspace(self):
        return self.bridge.create_workspace({'requestId': 'request-01', 'displayName': '测试工作区'})

    def test_workspace_idempotence_directory_scope_and_recovery(self):
        item = self.workspace()
        self.assertEqual(item, self.workspace())
        self.assertEqual(item['status'], 'directory-ready')
        self.assertIsNone(item['sandboxId'])
        self.assertFalse(item['isolationCapabilities']['process'])
        with self.assertRaises(BridgeError):
            self.bridge.create_workspace({'requestId': 'request-01', 'displayName': '另一个名字'})
        self.bridge.mkdir({'workspaceId': item['workspaceId'], 'relativePath': '资料'})
        root = self.bridge.workdir / item['workspaceId']
        self.assertTrue((root / '资料').is_dir())
        for name in ('../escaped', '/absolute', '资料/../outside', '资料//outside'):
            with self.assertRaises(BridgeError, msg=name):
                self.bridge.mkdir({'workspaceId': item['workspaceId'], 'relativePath': name})
        os.symlink(self.bridge.workdir / 'workspace', root / 'jump')
        with self.assertRaises(BridgeError):
            self.bridge.mkdir({'workspaceId': item['workspaceId'], 'relativePath': 'jump/escaped'})
        self.assertEqual(self.bridge.list_directory(item['workspaceId'])['folders'], ['资料'])
        with self.assertRaises(BridgeError):
            self.bridge.list_directory(item['workspaceId'], 'jump')
        rebuilt = Bridge(self.bridge.root, self.bridge.html)
        self.assertEqual(rebuilt.create_workspace({'requestId': 'request-01', 'displayName': '测试工作区'}), item)
        self.assertFalse((self.bridge.workdir / 'workspace' / 'escaped').exists())

    def test_credentials_balance_chat_usage_duplicate(self):
        item = self.workspace()
        cred = self.bridge.store_credential({'providerType': 'deepseek', 'secret': 'mock-secret-123'})
        ref = cred['credentialRef']
        self.assertNotIn('mock-secret-123', self.bridge.state_path.read_text())
        self.assertEqual(self.bridge.vault_path.stat().st_mode & 0o077, 0)
        profile = {'providerType': 'deepseek', 'profileId': 'p-1', 'credentialRef': ref}
        calls = []
        def fake_call(url, key, payload=None):
            calls.append((url, key, payload))
            if payload is None:
                return {'balance_infos': [{'currency': 'CNY', 'total_balance': '12.5'},
                                          {'currency': 'USD', 'total_balance': '0'}]}
            return {'choices': [{'message': {'content': '回答'}}],
                    'usage': {'prompt_tokens': 11, 'completion_tokens': 4, 'prompt_cache_hit_tokens': 2}}
        with patch.object(Bridge, '_provider_call', staticmethod(fake_call)), \
                patch.object(Bridge, '_provider_chat_call', staticmethod(lambda url, key, payload, job: fake_call(url, key, payload))):
            balance = self.bridge.balance({'profile': profile})
            self.assertEqual([e['unit'] for e in balance['entries']], ['CNY', 'USD'])
            response = self.bridge.chat({'requestId': 'r-1', 'workspaceId': item['workspaceId'],
                'profile': profile, 'modelId': 'deepseek-flash', 'spaceId': 'main',
                'text': '你好', 'history': [{'role': 'assistant', 'content': '上一次'}]})
        self.assertEqual(response['text'], '回答')
        self.assertEqual(response['usage']['inputTokens'], 11)
        self.assertEqual(calls[-1][2]['messages'][-1], {'role': 'user', 'content': '你好'})
        with self.assertRaises(BridgeError):
            self.bridge.chat({'requestId': 'r-1', 'workspaceId': item['workspaceId'],
                'profile': profile, 'modelId': 'deepseek-flash', 'text': '重复'})
        self.assertEqual(len(calls), 2)
        self.assertEqual(Bridge(self.bridge.root, self.bridge.html).state['usage']['r-1']['status'], 'completed')

    def test_team_task_and_plugin_lifecycle(self):
        item = self.workspace()
        workspace_id = item['workspaceId']
        room = 'SPACE-TEAM:' + workspace_id
        message = self.bridge.message({'workspaceId': workspace_id, 'roomId': room,
                                      'messageId': 'msg-1', 'text': '整理资料'})
        task = self.bridge.task({'workspaceId': workspace_id, 'sourceMessageId': message['messageId'], 'taskId': 'task-1'})
        self.assertEqual(task['executionState'], 'pending')
        with self.assertRaises(BridgeError):
            self.bridge.task_status({'workspaceId': workspace_id, 'taskId': 'task-1', 'executionState': 'completed'})
        self.assertEqual(self.bridge.task_status({'workspaceId': workspace_id, 'taskId': 'task-1', 'executionState': 'running'})['executionState'], 'running')
        self.assertEqual(self.bridge.task_status({'workspaceId': workspace_id, 'taskId': 'task-1', 'executionState': 'completed'})['executionState'], 'completed')
        other = self.bridge.create_workspace({'requestId': 'request-02', 'displayName': '另一个'})
        other_message = self.bridge.message({'workspaceId': other['workspaceId'],
            'roomId': 'SPACE-TEAM:' + other['workspaceId'], 'messageId': 'msg-other', 'text': '另一个工作区'})
        with self.assertRaises(BridgeError):
            self.bridge.task({'workspaceId': other['workspaceId'], 'sourceMessageId': other_message['messageId'], 'taskId': 'task-1'})
        with self.assertRaises(BridgeError):
            self.bridge.task_status({'workspaceId': other['workspaceId'], 'taskId': 'task-1', 'executionState': 'failed'})
        installed = self.bridge.plugin('install', {'workspaceId': workspace_id,
            'pluginId': 'dsh-workspace-index', 'version': '1.0.0',
            'requestedCapabilities': ['列出当前工作区根目录名称']})
        args = {'workspaceId': workspace_id, 'installationId': installed['installationId']}
        with self.assertRaises(BridgeError):
            self.bridge.plugin('enable', {**args, 'enabled': True})
        self.bridge.plugin('configure', args)
        self.bridge.plugin('enable', {**args, 'enabled': True})
        repeated = self.bridge.plugin('install', {'workspaceId': workspace_id,
            'pluginId': 'dsh-workspace-index', 'version': '1.0.0',
            'requestedCapabilities': ['列出当前工作区根目录名称']})
        self.assertTrue(repeated['binding']['enabled'])
        self.assertTrue(repeated['binding']['configured'])
        self.bridge.mkdir({'workspaceId': workspace_id, 'relativePath': '本机文件夹'})
        entries = self.bridge.plugin('run', args)['entries']
        self.assertEqual(entries, [{'name': '本机文件夹', 'type': 'directory'}])
        self.bridge.plugin('uninstall', args)
        with self.assertRaises(BridgeError):
            self.bridge.plugin('run', args)

    def test_http_origin_and_token_gate(self):
        server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler_for(self.bridge, 8765))
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            conn = http.client.HTTPConnection('127.0.0.1', server.server_port)
            conn.request('POST', '/api/workspaces', json.dumps({'requestId': 'r-3', 'displayName': 'test'}),
                         {'Content-Type': 'application/json', 'Origin': 'https://bad.example'})
            self.assertEqual(conn.getresponse().status, 403)
            conn.request('POST', '/api/workspaces', json.dumps({'requestId': 'r-3', 'displayName': 'test'}),
                         {'Content-Type': 'application/json', 'X-DSH-Token': self.bridge.csrf})
            result = conn.getresponse()
            self.assertEqual(result.status, 200)
            self.assertEqual(json.load(result)['status'], 'directory-ready')
            conn.close()
        finally:
            server.shutdown()
            server.server_close()

    def test_health_hides_control_secret_and_busy_shutdown_rejected(self):
        import hashlib
        secret = 'test-private-control'
        server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler_for(self.bridge, 8765,
            {'version': '17.4.31', 'releaseId': 'test-release'}, secret))
        thread = threading.Thread(target=server.serve_forever, daemon=True); thread.start()
        conn = http.client.HTTPConnection('127.0.0.1', server.server_port)
        try:
            conn.request('GET', '/api/health'); health = json.load(conn.getresponse())
            self.assertEqual(health['instanceId'], hashlib.sha256(secret.encode()).hexdigest())
            self.assertNotIn(secret, json.dumps(health))
            headers = {'Content-Type': 'application/json', 'X-DSH-Token': self.bridge.csrf}
            conn.request('POST', '/api/control/shutdown', '{}', headers)
            response = conn.getresponse(); self.assertEqual(response.status, 403); response.read()
            self.bridge.state['usage']['test-running'] = {'status': 'running'}
            headers['X-DSH-Control'] = secret
            conn.request('POST', '/api/control/shutdown', '{}', headers)
            response = conn.getresponse(); self.assertEqual(response.status, 409); response.read()
            self.assertFalse(self.bridge.draining)
            self.bridge.state['usage'].clear()
            conn.request('POST', '/api/control/shutdown', '{}', headers)
            response = conn.getresponse(); self.assertEqual(response.status, 200); response.read()
            thread.join(timeout=2); self.assertFalse(thread.is_alive())
        finally:
            conn.close(); server.shutdown(); server.server_close()

    def chat_input(self, request_id='cancel-test'):
        item = self.workspace()
        ref = self.bridge.store_credential({'providerType': 'deepseek', 'secret': 'mock-only-secret'})['credentialRef']
        return {'requestId': request_id, 'workspaceId': item['workspaceId'], 'text': 'test',
            'spaceId': 'main', 'modelId': 'mock-model',
            'profile': {'providerType': 'deepseek', 'profileId': 'mock-profile', 'credentialRef': ref}}

    def http_post(self, server, route, data, **headers):
        conn = http.client.HTTPConnection('127.0.0.1', server.server_port, timeout=4)
        try:
            conn.request('POST', route, json.dumps(data),
                {'Content-Type': 'application/json', 'X-DSH-Token': self.bridge.csrf, **headers})
            response = conn.getresponse()
            return response.status, json.load(response)
        finally:
            conn.close()

    def test_stop_overtakes_request_and_repeated_stop_preserves_identity(self):
        data = self.chat_input('before-admission')
        stop = {'requestId': data['requestId'], 'workspaceId': data['workspaceId']}
        self.assertTrue(self.bridge.cancel_chat(stop)['cancelled'])
        self.assertTrue(self.bridge.cancel_chat(stop)['cancelled'])
        with patch.object(Bridge, '_provider_chat_call') as provider:
            with self.assertRaises(BridgeError) as error:
                self.bridge.chat(data)
            self.assertEqual(error.exception.code, 'cancelled')
            provider.assert_not_called()
        with self.assertRaises(BridgeError):
            self.bridge.cancel_chat({**stop, 'workspaceId': 'workspace'})
        self.assertNotIn(data['requestId'], self.bridge.state['usage'])

    def test_http_stop_interrupts_upstream_headers_and_partial_body(self):
        for partial_body in (False, True):
            with self.subTest(partial_body=partial_body):
                admitted, release = threading.Event(), threading.Event()
                raw = json.dumps({'choices': [{'message': {'content': 'must not arrive'}}],
                    'usage': {'prompt_tokens': 4, 'completion_tokens': 7}}).encode()
                class Provider(http.server.BaseHTTPRequestHandler):
                    def log_message(self, *_):
                        pass
                    def do_POST(self):
                        self.rfile.read(int(self.headers['Content-Length']))
                        if partial_body:
                            self.send_response(200)
                            self.send_header('Content-Length', str(len(raw)))
                            self.send_header('Connection', 'close')
                            self.end_headers()
                            self.wfile.write(raw[:10]); self.wfile.flush()
                        admitted.set(); release.wait(3)
                        try:
                            if not partial_body:
                                self.send_response(200); self.send_header('Content-Length', str(len(raw))); self.end_headers()
                            self.wfile.write(raw[10:] if partial_body else raw)
                        except (BrokenPipeError, ConnectionResetError):
                            pass
                upstream = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Provider)
                threading.Thread(target=upstream.serve_forever, daemon=True).start()
                server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler_for(self.bridge, 8765))
                threading.Thread(target=server.serve_forever, daemon=True).start()
                data = self.chat_input('partial-body' if partial_body else 'waiting-headers')
                result = []
                factory = lambda *_args, **_kwargs: http.client.HTTPConnection('127.0.0.1', upstream.server_port, timeout=3)
                try:
                    with patch('dsh_bridge.http.client.HTTPSConnection', factory):
                        worker = threading.Thread(target=lambda: result.append(self.http_post(server, '/api/chat', data)))
                        worker.start(); self.assertTrue(admitted.wait(2))
                        stop = {'requestId': data['requestId'], 'workspaceId': data['workspaceId']}
                        status, _ = self.http_post(server, '/api/chat/cancel', stop, Origin='https://bad.example')
                        self.assertEqual(status, 403)
                        status, _ = self.http_post(server, '/api/chat/cancel', {**stop, 'workspaceId': 'workspace'})
                        self.assertEqual(status, 409)
                        self.assertFalse(self.bridge.active_chats[data['requestId']].cancelled.is_set())
                        status, response = self.http_post(server, '/api/chat/cancel', stop)
                        self.assertEqual(status, 200); self.assertTrue(response['cancelled'])
                        worker.join(1.5); self.assertFalse(worker.is_alive(), 'stop did not interrupt the socket')
                        self.assertEqual(result[0][0], 409); self.assertEqual(result[0][1]['code'], 'cancelled')
                    record = self.bridge.state['usage'][data['requestId']]
                    self.assertEqual(record['status'], 'cancelled')
                    self.assertIsNone(record['inputTokens']); self.assertIsNone(record['outputTokens'])
                    self.assertNotIn(data['requestId'], self.bridge.active_chats)
                    self.assertTrue(self.bridge.cancel_chat(stop)['cancelled'])
                    self.assertEqual(Bridge(self.bridge.root, self.bridge.html).state['usage'][data['requestId']]['status'], 'cancelled')
                finally:
                    release.set(); server.shutdown(); server.server_close(); upstream.shutdown(); upstream.server_close()

    def test_cancelled_adapter_still_blocks_update_until_settled(self):
        admitted, release = threading.Event(), threading.Event()
        data = self.chat_input('delayed-adapter'); secret = 'mock-control'
        server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler_for(self.bridge, 8765, {}, secret))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        result = []
        def delayed(_url, _key, _payload, _job):
            admitted.set(); release.wait(3)
            return {'choices': [{'message': {'content': 'late answer'}}]}
        try:
            with patch.object(Bridge, '_provider_chat_call', staticmethod(delayed)):
                worker = threading.Thread(target=lambda: result.append(self.http_post(server, '/api/chat', data)))
                worker.start(); self.assertTrue(admitted.wait(2))
                self.http_post(server, '/api/chat/cancel', {'requestId': data['requestId'], 'workspaceId': data['workspaceId']})
                self.assertEqual(self.bridge.state['usage'][data['requestId']]['status'], 'cancelled')
                status, response = self.http_post(server, '/api/control/shutdown', {}, **{'X-DSH-Control': secret})
                self.assertEqual(status, 409); self.assertEqual(response['code'], 'busy'); self.assertFalse(self.bridge.draining)
                release.set(); worker.join(2); self.assertFalse(worker.is_alive())
                self.assertEqual(result[0][1]['code'], 'cancelled'); self.assertNotIn('text', result[0][1])
            self.assertFalse(self.bridge.active_chats)
        finally:
            release.set(); server.shutdown(); server.server_close()

    def test_cancellable_transport_success_and_provider_errors(self):
        cases = [(200, {'choices': [{'message': {'content': 'complete'}}],
            'usage': {'prompt_tokens': 8, 'completion_tokens': 3}}, None),
            (401, {'error': 'mock'}, 'forbidden'), (200, b'not-json', 'provider-error')]
        for index, (status, payload, error_code) in enumerate(cases):
            with self.subTest(status=status, error_code=error_code):
                raw = payload if isinstance(payload, bytes) else json.dumps(payload).encode()
                observed = []
                class Provider(http.server.BaseHTTPRequestHandler):
                    def log_message(self, *_):
                        pass
                    def do_POST(self):
                        observed.append(json.loads(self.rfile.read(int(self.headers['Content-Length']))))
                        self.send_response(status); self.send_header('Content-Length', str(len(raw))); self.end_headers()
                        self.wfile.write(raw)
                upstream = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Provider)
                threading.Thread(target=upstream.serve_forever, daemon=True).start()
                data = self.chat_input('settle-' + str(index))
                factory = lambda *_args, **_kwargs: http.client.HTTPConnection('127.0.0.1', upstream.server_port, timeout=2)
                try:
                    with patch('dsh_bridge.http.client.HTTPSConnection', factory):
                        if error_code:
                            with self.assertRaises(BridgeError) as error:
                                self.bridge.chat(data)
                            self.assertEqual(error.exception.code, error_code)
                            self.assertEqual(self.bridge.state['usage'][data['requestId']]['status'], 'failed')
                        else:
                            result = self.bridge.chat(data)
                            self.assertEqual(result['text'], 'complete')
                            self.assertEqual(result['usage']['inputTokens'], 8)
                            self.assertEqual(result['usage']['outputTokens'], 3)
                            self.assertFalse(self.bridge.cancel_chat({'requestId': data['requestId'], 'workspaceId': data['workspaceId']})['cancelled'])
                    self.assertFalse(observed[0]['stream']); self.assertFalse(self.bridge.active_chats)
                finally:
                    upstream.shutdown(); upstream.server_close()


if __name__ == '__main__':
    unittest.main()
