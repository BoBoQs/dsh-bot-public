"""Run the generated shell installer with a private simulated phone home."""
import contextlib
import io
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import unittest

from test_manager import ROOT, fixture
from runtime.manager import Manager
from tools.release import build


class BootstrapTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='dsh-bootstrap-test-')
        self.root = Path(self.temp.name)
        self.home = self.root / 'phone home'; self.home.mkdir()
        self.prefix = self.root / 'termux prefix'; (self.prefix / 'bin').mkdir(parents=True)
        with socket.socket() as port:
            port.bind(('127.0.0.1', 0)); self.port = port.getsockname()[1]
        packages = self.root / 'packages'; packages.mkdir()
        with contextlib.redirect_stdout(io.StringIO()):
            _, _, source = fixture(ROOT, packages)
            build(source, self.root / 'downloads with spaces')
        self.installer = self.root / 'downloads with spaces/DSH_v17.4.31.sh'
        # Test adapter changes Path.home only; normal system HOME remains untouched.
        adapter = self.prefix / 'bin/python3'
        adapter.write_text('#!' + sys.executable + '''
import os, runpy, sys
from pathlib import Path
from unittest.mock import patch
with patch.object(Path, 'home', return_value=Path(os.environ['DSH_TEST_HOME'])):
    sys.argv.pop(0)
    if sys.argv[0] == '-':
        exec(compile(sys.stdin.read(), '<installer>', 'exec'), {'__name__': '__main__'})
    else:
        runpy.run_path(sys.argv[0], run_name='__main__')
''')
        adapter.chmod(0o700)
        self.env = {**os.environ, 'PREFIX': str(self.prefix),
                    'PATH': str(self.prefix / 'bin') + os.pathsep + os.environ['PATH'],
                    'DSH_TEST_HOME': str(self.home), 'DSH_UI_PORT': str(self.port)}

    def tearDown(self):
        manager = Manager(self.home, self.port, open_browser=False)
        with contextlib.redirect_stdout(io.StringIO()): manager.stop()
        self.temp.cleanup()

    def command(self, path, *args):
        return subprocess.run(['bash', str(path), *args], env=self.env,
                              text=True, capture_output=True, timeout=15)

    def test_shell_install_repeat_fixed_shortcut_and_custom_port(self):
        unrelated = self.prefix / 'bin/dsh'; unrelated.write_text('unrelated command\n')
        first = self.command(self.installer)
        self.assertEqual(first.returncode, 0, first.stderr)
        manager = Manager(self.home, self.port, open_browser=False)
        pid = manager.read_json(manager.process_path)['pid']
        second = self.command(self.installer)
        self.assertEqual(second.returncode, 0, second.stderr)
        self.assertEqual(manager.read_json(manager.process_path)['pid'], pid)
        launcher = self.prefix / 'bin/dsh-ui'
        self.assertNotIn('17.4.31', launcher.read_text())
        self.assertIn('controller/manager.py', launcher.read_text())
        self.assertEqual(launcher.stat().st_mode & 0o777, 0o700)
        status = self.command(launcher, 'status')
        self.assertEqual(status.returncode, 0, status.stderr)
        result = json.loads(status.stdout)
        self.assertEqual(result['version'], '17.4.31')
        self.assertEqual(result['url'], f'http://127.0.0.1:{self.port}/')
        self.assertTrue(result['running'])
        self.assertEqual(unrelated.read_text(), 'unrelated command\n')
        self.assertEqual(self.command(launcher, 'stop').returncode, 0)
        self.assertFalse(manager.status()['running'])
        self.assertEqual(self.command(launcher).returncode, 0)
        self.assertTrue(manager.status()['running'])

    def test_custom_shortcut_and_damaged_installer_preserved(self):
        shortcut = self.prefix / 'bin/dsh-ui'; shortcut.write_text('user command\n')
        blocked = self.command(self.installer)
        self.assertNotEqual(blocked.returncode, 0)
        self.assertIn('同名启动命令已有其他内容', blocked.stderr)
        self.assertEqual(shortcut.read_text(), 'user command\n')
        self.assertFalse((self.home / '.local/share/dsh-prototype/current.json').exists())
        shortcut.unlink()
        header, payload = self.installer.read_bytes().split(b'\n__DSH_PAYLOAD__\n', 1)
        damaged = self.root / 'damaged.sh'
        damaged.write_bytes(header + b'\n__DSH_PAYLOAD__\n' + payload.replace(b'U', b'V', 1))
        rejected = self.command(damaged)
        self.assertNotEqual(rejected.returncode, 0)
        self.assertIn('安装文件损坏', rejected.stderr)
        self.assertFalse((self.home / '.local/share/dsh-prototype/current.json').exists())


if __name__ == '__main__':
    unittest.main()
