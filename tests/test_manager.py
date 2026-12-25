import contextlib
import copy
import io
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import tempfile
import unittest
import urllib.request
import zipfile
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / 'tools'))
from runtime.manager import Manager, UpdateError, atomic_write, release_id, sha, verify_zip
from tools.release import collect, write_archive, verify, seal, begin, build


def fixture(base, output, version='17.4.31', parent=None, fault=None):
    root = output / ('src-' + version)
    shutil.copytree(base, root, ignore=shutil.ignore_patterns('__pycache__', '*.pyc'))
    manifest = json.loads((root / 'manifest.json').read_text())
    previous = manifest['version']
    old_file = root / manifest['frontend']
    content = old_file.read_text().replace('v' + previous, 'v' + version)
    old_file.unlink()
    manifest.update(version=version, frontend='source/DSH_v' + version + '.html', phase='released')
    (root / manifest['frontend']).write_text(content)
    if parent:
        manifest['base'] = {'version': parent['version'], 'releaseId': parent['releaseId']}
    for name in ['HANDOFF.md', 'TASKS.md', 'CHANGELOG.md', 'README.md']:
        text = (root / name).read_text().replace('Version: ' + previous, 'Version: ' + version)
        if name == 'HANDOFF.md': text += '\nRelease status: ready-for-device-test\n'
        if name == 'TASKS.md': text += '\nTask status: complete\n'
        (root / name).write_text(text)
    service = root / manifest['service']
    if fault == 'boot':
        service.write_text("raise RuntimeError('test boot failure')\n" + service.read_text())
    elif fault == 'state':
        text = service.read_text().replace('    args = parser.parse_args()', "    args = parser.parse_args()\n    Path(args.state_dir).joinpath('state.json').write_text('{}')\n    raise RuntimeError('test startup damaged state')")
        service.write_text(text)
    elif fault == 'hang':
        service.write_text(service.read_text().replace('    args = parser.parse_args()', '    args = parser.parse_args()\n    import time\n    time.sleep(60)'))
    elif fault == 'controller':
        path = root / 'runtime/manager.py'; path.write_text(path.read_text() + '\n# incompatible controller edit\n')
    elif fault == 'schema':
        manifest['bridgeDataSchema'] = 2
    elif fault == 'comment':
        service.write_text(service.read_text() + '\n# different content same version\n')
    manifest['files'] = collect(root)
    manifest['releaseId'] = release_id(manifest)
    atomic_write(root / 'manifest.json', manifest)
    path = output / ('DSH_v' + version + '.zip')
    write_archive(root, path)
    return path, manifest, root


class ManagerTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='dsh-update-test-')
        self.root = Path(self.temp.name)
        self.home = self.root / 'phone'; self.home.mkdir()
        self.packages = self.root / 'packages'; self.packages.mkdir()
        with socket.socket() as port:
            port.bind(('127.0.0.1', 0)); self.port = port.getsockname()[1]
        self.manager = Manager(self.home, self.port, open_browser=False, timeout=8)
        self.package, self.manifest, self.source = fixture(ROOT, self.packages)
        self.silent = contextlib.redirect_stdout(io.StringIO()); self.silent.__enter__()

    def tearDown(self):
        try:
            pointer = self.manager.read_json(self.manager.pointer_path)
            if pointer.get('active') and self.manager.matches(pointer['active']):
                self.manager.stop_ref(pointer['active'])
            for process in self.manager.children.values():
                if process.poll() is None: process.terminate()
                process.wait(timeout=4)
        finally:
            self.silent.__exit__(None, None, None)
            self.temp.cleanup()

    def post(self, path, data):
        info = json.loads(self.manager.request('api/bootstrap'))
        return json.loads(self.manager.request(path, data, info['token']))

    def activate(self):
        self.manager.update(self.package)

    def test_install_start_reuse_and_health(self):
        self.activate()
        pid = self.manager.read_json(self.manager.process_path)['pid']
        self.manager.start(); self.manager.update(self.package)
        self.assertEqual(self.manager.read_json(self.manager.process_path)['pid'], pid)
        self.assertEqual(self.manager.health()['version'], '17.4.31')
        self.assertEqual(self.manager.status()['url'], f'http://127.0.0.1:{self.port}/')

    def test_update_and_manual_rollback_preserve_latest_data(self):
        self.activate()
        workspace = self.post('api/workspaces', {'requestId': 'first-workspace', 'displayName': '保留工作区'})
        secret = self.post('api/credentials', {'providerType': 'deepseek', 'secret': 'test-private-secret'})
        next_zip, next_manifest, _ = fixture(ROOT, self.packages, '17.4.32', self.manifest)
        self.manager.update(next_zip)
        self.post('api/messages', {'workspaceId': workspace['workspaceId'], 'roomId': 'SPACE-TEAM:' + workspace['workspaceId'], 'messageId': 'after-update', 'text': '升级后新增数据'})
        before = json.loads((self.manager.state_root / 'state.json').read_text())
        self.manager.rollback()
        after = json.loads((self.manager.state_root / 'state.json').read_text())
        self.assertEqual(before, after)
        self.assertEqual(self.manager.status()['version'], '17.4.31')
        vault = self.manager.state_root / 'credentials.json'
        self.assertIn(secret['credentialRef'], json.loads(vault.read_text()))
        self.assertEqual(vault.stat().st_mode & 0o077, 0)
        self.assertEqual(self.manager.status()['previousVersion'], '17.4.32')

    def test_bad_boot_restores_old_service_and_state(self):
        self.activate()
        self.post('api/workspaces', {'requestId': 'saved-workspace', 'displayName': '恢复前数据'})
        before = json.loads((self.manager.state_root / 'state.json').read_text())
        bad, _, _ = fixture(ROOT, self.packages, '17.4.32', self.manifest, 'state')
        with self.assertRaisesRegex(UpdateError, '已恢复'):
            self.manager.update(bad)
        self.assertEqual(self.manager.status()['version'], '17.4.31')
        self.assertTrue(self.manager.status()['running'])
        self.assertEqual(json.loads((self.manager.state_root / 'state.json').read_text()), before)
        self.assertFalse(self.manager.journal_path.exists())

    def test_corrupt_archive_does_not_stop_running_service(self):
        self.activate()
        pid = self.manager.read_json(self.manager.process_path)['pid']
        next_zip, _, _ = fixture(ROOT, self.packages, '17.4.32', self.manifest)
        with zipfile.ZipFile(next_zip) as archive: content = {n: archive.read(n) for n in archive.namelist()}
        content['service/dsh_bridge.py'] += b'\n# altered bytes'
        with zipfile.ZipFile(next_zip, 'w') as archive:
            for name, data in content.items(): archive.writestr(name, data)
        with self.assertRaisesRegex(UpdateError, '校验失败'):
            self.manager.update(next_zip)
        self.assertEqual(self.manager.read_json(self.manager.process_path)['pid'], pid)
        self.assertTrue(self.manager.status()['running'])

    def test_same_version_changed_bytes_rejected(self):
        self.activate()
        alternate = self.root / 'alternate'; alternate.mkdir()
        bad, _, _ = fixture(ROOT, alternate, fault='comment')
        with self.assertRaisesRegex(UpdateError, '相同版本'):
            self.manager.update(bad)
        self.assertTrue(self.manager.status()['running'])

    def test_wrong_base_schema_controller_rejected_before_install(self):
        self.activate()
        for name, parent, fault in [('base', {'version': '17.4.31', 'releaseId': 'wrong-id'}, None),
                                    ('schema', self.manifest, 'schema'), ('controller', self.manifest, 'controller')]:
            output = self.root / name; output.mkdir()
            bad, _, _ = fixture(ROOT, output, '17.4.32', parent, fault)
            with self.assertRaises(UpdateError): self.manager.update(bad)
            self.assertTrue(self.manager.status()['running'])
            self.assertFalse((self.manager.root / 'releases/17.4.32').exists())

    def test_busy_request_prevents_update(self):
        self.activate()
        path = self.manager.state_root / 'state.json'
        # Restart with a recovered request, then a test-only adapter marks live usage.
        new, _, _ = fixture(ROOT, self.packages, '17.4.32', self.manifest)
        original = self.manager.request
        with patch.object(self.manager, 'request', wraps=original) as request:
            def route(endpoint='', payload=None, token=None, control=None):
                if endpoint == 'api/control/shutdown':
                    import urllib.error
                    raise urllib.error.HTTPError(self.manager.url, 409, 'busy', {}, None)
                return original(endpoint, payload, token, control)
            request.side_effect = route
            with self.assertRaisesRegex(UpdateError, '模型请求进行中'): self.manager.update(new)
        self.assertTrue(self.manager.status()['running'])

    def test_legacy_17_4_30_takeover_and_rollback(self):
        legacy = self.manager.root / '17.4.30'; legacy.mkdir()
        with zipfile.ZipFile(ROOT / 'tests/fixtures/legacy-17.4.30.zip') as packed: packed.extractall(legacy)
        process = subprocess.Popen([sys.executable, str(legacy / 'service/dsh_bridge.py'),
            '--port', str(self.port), '--state-dir', str(self.manager.state_root)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        self.manager.children[process.pid] = process
        atomic_write(self.manager.runtime / 'process.json', {'pid': process.pid, 'url': self.manager.url})
        ref = self.manager.legacy_ref()
        # Some test containers expose host /proc PIDs while Popen returns namespace PIDs.
        # The fixture processes are the only allowed legacy PIDs in that environment.
        if not self.manager.pid_matches(process.pid, legacy / 'service/dsh_bridge.py'):
            original = self.manager.pid_matches
            def owned_fixture(pid, script):
                child = self.manager.children.get(pid)
                return bool(child and child.poll() is None and script == legacy / 'service/dsh_bridge.py') or original(pid, script)
            self.pid_adapter = patch.object(self.manager, 'pid_matches', side_effect=owned_fixture)
            self.pid_adapter.start()
            self.addCleanup(self.pid_adapter.stop)
        import time
        for _ in range(60):
            if self.manager.matches(ref): break
            time.sleep(.05)
        self.assertTrue(self.manager.matches(ref))
        self.post('api/workspaces', {'requestId': 'legacy-workspace', 'displayName': '旧版工作区'})
        self.manager.update(self.package)
        self.assertEqual(self.manager.status()['previousVersion'], '17.4.30')
        self.manager.rollback()
        self.assertEqual(self.manager.status()['version'], '17.4.30')
        self.assertTrue(self.manager.status()['running'])
        state = json.loads((self.manager.state_root / 'state.json').read_text())
        self.assertTrue(any(item['displayName'] == '旧版工作区' for item in state['workspaces'].values()))

    def test_foreign_service_never_stopped_or_port_changed(self):
        import http.server
        import threading
        class Foreign(http.server.BaseHTTPRequestHandler):
            def do_GET(self): self.send_response(200); self.end_headers(); self.wfile.write(b'other app')
            def log_message(self, *args): pass
        server = http.server.ThreadingHTTPServer(('127.0.0.1', self.port), Foreign)
        thread = threading.Thread(target=server.serve_forever, daemon=True); thread.start()
        try:
            with self.assertRaisesRegex(UpdateError, '其他服务'): self.manager.update(self.package)
            self.assertEqual(self.manager.request(), b'other app')
            self.assertFalse(self.manager.pointer_path.exists())
            self.assertEqual(self.manager.port, self.port)
        finally: server.shutdown(); server.server_close()

    def test_interrupted_transition_recovers_old_release(self):
        self.activate()
        old = self.manager.read_json(self.manager.pointer_path)['active']
        new_zip, _, _ = fixture(ROOT, self.packages, '17.4.32', self.manifest)
        new, _ = self.manager.install_archive(new_zip)
        self.manager.stop_ref(old)
        snapshot = self.manager.snapshot()
        atomic_write(self.manager.journal_path, {'old': old, 'new': new, 'snapshot': snapshot})
        self.manager.start_ref(new)
        self.manager.start()  # lock recovers journal before start
        self.assertEqual(self.manager.status()['version'], '17.4.31')
        self.assertTrue(self.manager.status()['running'])
        self.assertFalse(self.manager.journal_path.exists())

    def test_pre_health_crash_cleans_only_started_candidate(self):
        self.activate()
        old = self.manager.read_json(self.manager.pointer_path)['active']
        new_zip, _, _ = fixture(ROOT, self.packages, '17.4.32', self.manifest, 'hang')
        new, _ = self.manager.install_archive(new_zip)
        self.manager.stop_ref(old)
        snapshot = self.manager.snapshot()
        atomic_write(self.manager.journal_path, {'old': old, 'new': new, 'snapshot': snapshot})
        instance = 'a' * 32
        process = subprocess.Popen([sys.executable, str(self.manager.path_for(new) / 'service/dsh_bridge.py'),
            '--port', str(self.port), '--state-dir', str(self.manager.state_root),
            '--manifest', str(self.manager.path_for(new) / 'manifest.json'), '--instance-id', instance],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        self.manager.children[process.pid] = process
        atomic_write(self.manager.process_path, {'pid': process.pid, 'url': self.manager.url, 'releaseId': new['releaseId'], 'instanceId': instance})
        self.manager.start()
        self.assertIsNotNone(process.poll())
        self.assertEqual(self.manager.status()['version'], '17.4.31')
        self.assertTrue(self.manager.status()['running'])

    def test_snapshot_failure_restarts_original_service(self):
        self.activate()
        package, _, _ = fixture(ROOT, self.packages, '17.4.32', self.manifest)
        with patch.object(self.manager, 'snapshot', side_effect=OSError('test disk full')):
            with self.assertRaisesRegex(UpdateError, '更新准备失败'): self.manager.update(package)
        self.assertTrue(self.manager.status()['running'])
        self.assertEqual(self.manager.status()['version'], '17.4.31')

    def test_pointer_written_before_storage_error_keeps_consistent_new_release(self):
        self.activate()
        self.post('api/workspaces', {'requestId': 'commit-data', 'displayName': '提交时数据'})
        package, _, _ = fixture(ROOT, self.packages, '17.4.32', self.manifest)
        original = atomic_write
        def fail_after_replace(path, value):
            original(path, value)
            if path == self.manager.pointer_path:
                raise OSError('test directory fsync failed after replace')
        with patch('runtime.manager.atomic_write', side_effect=fail_after_replace):
            with self.assertRaisesRegex(UpdateError, '新版指针已写入'): self.manager.update(package)
        self.assertTrue(self.manager.journal_path.exists())
        status = self.manager.status()
        self.assertEqual(status['version'], '17.4.32')
        self.assertTrue(status['running'])
        self.assertFalse(self.manager.journal_path.exists())
        self.assertTrue(self.post('api/workspaces', {'requestId': 'commit-data', 'displayName': '提交时数据'})['workspaceId'])

    def test_zip_traversal_and_duplicate_names_rejected(self):
        for name in ['../escape', 'service\\escape.py']:
            path = self.root / 'bad.zip'
            with zipfile.ZipFile(path, 'w') as archive:
                archive.writestr(name, 'bad'); archive.writestr('manifest.json', '{}')
            with self.assertRaises(UpdateError): verify_zip(path)
        path = self.root / 'duplicate.zip'
        with zipfile.ZipFile(path, 'w') as archive:
            archive.writestr('manifest.json', '{}'); archive.writestr('manifest.json', '{}')
        with self.assertRaises(UpdateError): verify_zip(path)


class ReleaseToolTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='dsh-release-test-')
        self.root = Path(self.temp.name)
        _, self.manifest, self.source = fixture(ROOT, self.root)
        self.silent = contextlib.redirect_stdout(io.StringIO()); self.silent.__enter__()

    def tearDown(self):
        self.silent.__exit__(None, None, None); self.temp.cleanup()

    def test_verify_and_reproducible_build(self):
        verify(self.source)
        one, two = self.root / 'one', self.root / 'two'
        build(self.source, one); build(self.source, two)
        self.assertEqual((one / 'DSH_v17.4.31.zip').read_bytes(), (two / 'DSH_v17.4.31.zip').read_bytes())
        self.assertEqual((one / 'DSH_v17.4.31.sh').read_bytes(), (two / 'DSH_v17.4.31.sh').read_bytes())

    def test_begin_archive_increment_and_controller_unchanged(self):
        before = (self.source / 'runtime/manager.py').read_bytes()
        begin(self.source, '17.4.32')
        manifest = json.loads((self.source / 'manifest.json').read_text())
        self.assertEqual(manifest['base']['releaseId'], self.manifest['releaseId'])
        self.assertEqual(manifest['phase'], 'working')
        self.assertTrue((self.source / 'docs/HISTORY.md').is_file())
        self.assertFalse((self.source / 'docs/archive').exists())
        self.assertFalse(list((self.source / 'dist').glob('DSH_UI_v*.zip*')))
        self.assertTrue((self.source / 'dist/DSH_UI_v17.4.124.apk').is_file())
        self.assertEqual((self.source / 'runtime/manager.py').read_bytes(), before)
        self.assertTrue((self.source / 'source/DSH_v17.4.32.html').is_file())
        readme = (self.source / 'README.md').read_text()
        self.assertIn('Version: 17.4.32', readme)
        self.assertIn('python tools/release.py begin 17.4.33', readme)
        verify(self.source, working=True)
        with self.assertRaisesRegex(UpdateError, '尚未完成'): seal(self.source)

    def test_scratch_and_generated_evidence_are_not_packaged(self):
        (self.source / 'scratch').mkdir(); (self.source / 'scratch/note.txt').write_text('one-off')
        (self.source / 'docs/some-checks.json').write_text('{}')
        files = collect(self.source)
        self.assertNotIn('scratch/note.txt', files); self.assertNotIn('docs/some-checks.json', files)
        self.assertIn('docs/BASELINE.json', files)
        verify(self.source)

    def test_frozen_release_cannot_be_resealed_with_changed_bytes(self):
        (self.source / 'service/dsh_bridge.py').write_text('changed')
        with self.assertRaisesRegex(UpdateError, '已封版'): seal(self.source)


if __name__ == '__main__':
    unittest.main()
