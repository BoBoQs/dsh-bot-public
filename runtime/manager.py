#!/usr/bin/env python3
# DSH prototype managed controller v1
"""Stable Termux entry point. No remote downloads, no user-code execution tools."""
import argparse
import contextlib
import fcntl
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import secrets
import shutil
import signal
import socket
import stat
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile

APP_ID = 'dsh-prototype'
CONTROLLER_VERSION = 1
PROTOCOL = 1
DATA_SCHEMA = 1
LEGACY_HTML_SHA = '06b809f9313905b61cd784bcd76859a9de32f94079f27ddbadb57083c9cb61dc'
LEGACY_SERVICE_SHA = '3561a904c090b85c449936e10124106fe3d3a7e7f8c46e72711d70d22b9363d9'
MAX_MEMBER = 25 * 1024 * 1024
MAX_TOTAL = 100 * 1024 * 1024


class UpdateError(Exception):
    pass


def sha(data):
    return hashlib.sha256(data).hexdigest()


def canonical(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':')).encode()


def release_id(manifest):
    return sha(canonical({k: v for k, v in manifest.items() if k != 'releaseId'}))


def version_tuple(value):
    if not isinstance(value, str) or len(value.split('.')) != 3 or any(not p.isascii() or not p.isdigit() for p in value.split('.')):
        raise UpdateError('版本必须为三个数字，如 17.4.31')
    return tuple(int(p) for p in value.split('.'))


def member_path(value):
    if not isinstance(value, str) or not value or '\\' in value or '\0' in value or ':' in value:
        raise UpdateError('包内路径无效')
    path = PurePosixPath(value)
    if path.is_absolute() or any(p in ('', '.', '..') for p in value.split('/')):
        raise UpdateError('包内路径不能越界')
    return value


def check_manifest(manifest, controller_hash=None):
    if not isinstance(manifest, dict) or manifest.get('applicationId') != APP_ID or manifest.get('formatVersion') != 1:
        raise UpdateError('不是兼容的 DSH 完整工程包')
    version_tuple(manifest.get('version'))
    if manifest.get('phase') != 'released':
        raise UpdateError('此包仍是工作中版本，不能部署')
    if manifest.get('controllerVersion') != CONTROLLER_VERSION:
        raise UpdateError('控制器版本不兼容，需使用该版首次安装文件升级控制器')
    if manifest.get('bridgeProtocol') != PROTOCOL or manifest.get('bridgeDataSchema') != DATA_SCHEMA:
        raise UpdateError('接口或数据格式不兼容；本轮不自动迁移，请先完成迁移方案')
    if manifest.get('releaseId') != release_id(manifest):
        raise UpdateError('版本清单校验失败')
    files = manifest.get('files')
    if not isinstance(manifest.get('base'), dict) or manifest.get('frontend') != 'source/DSH_v' + manifest['version'] + '.html':
        raise UpdateError('基线或正式页面入口无效')
    if not isinstance(files, dict) or not files or len(files) > 500:
        raise UpdateError('文件清单无效')
    for name, digest in files.items():
        member_path(name)
        if name == 'manifest.json' or not isinstance(digest, str) or len(digest) != 64 or any(c not in '0123456789abcdef' for c in digest):
            raise UpdateError('文件校验值无效')
    for name in (manifest.get('frontend'), manifest.get('service'), 'runtime/manager.py',
                 'START_HERE.md', 'AGENTS.md', 'HANDOFF.md', 'TASKS.md', 'MODULES.md', 'REQUIREMENTS.md', 'CHANGELOG.md', 'README.md', 'tools/release.py', 'tools/bootstrap.sh'):
        if name not in files:
            raise UpdateError('完整包缺少入口、源码或交接文件：' + str(name))
    if controller_hash and files['runtime/manager.py'] != controller_hash:
        raise UpdateError('包内控制器有改动但版本未升级；请单独交付控制器升级，不静默替换启动脚本')
    return manifest


def verify_zip(path, controller_hash=None):
    try:
        with zipfile.ZipFile(path) as archive:
            entries = archive.infolist()
            names = [e.filename for e in entries]
            if len(names) != len(set(names)) or len(names) > 501:
                raise UpdateError('包内存在重复路径或文件过多')
            if sum(e.file_size for e in entries) > MAX_TOTAL:
                raise UpdateError('工程包超出大小上限')
            for entry in entries:
                member_path(entry.filename)
                mode = entry.external_attr >> 16
                if entry.is_dir() or (stat.S_IFMT(mode) and not stat.S_ISREG(mode)) or entry.file_size > MAX_MEMBER:
                    raise UpdateError('包内目录、符号链接或文件大小无效')
            if 'manifest.json' not in names:
                raise UpdateError('工程包缺少 manifest.json')
            manifest = check_manifest(json.loads(archive.read('manifest.json')), controller_hash)
            if set(names) != set(manifest['files']) | {'manifest.json'}:
                raise UpdateError('包内文件与清单不一致')
            for name, digest in manifest['files'].items():
                if sha(archive.read(name)) != digest:
                    raise UpdateError('文件校验失败：' + name)
            return manifest
    except (zipfile.BadZipFile, json.JSONDecodeError, KeyError, OSError, RuntimeError) as error:
        raise UpdateError('工程包不可读取或已损坏') from error


def verify_directory(root, controller_hash=None):
    root = Path(root)
    try:
        manifest = check_manifest(json.loads((root / 'manifest.json').read_text()), controller_hash)
        for name, digest in manifest['files'].items():
            path = root / name
            if path.is_symlink() or not path.resolve().is_relative_to(root.resolve()) or not path.is_file() or sha(path.read_bytes()) != digest:
                raise UpdateError('安装文件已变更或缺失：' + name)
        return manifest
    except (OSError, json.JSONDecodeError) as error:
        raise UpdateError('安装清单不可读取') from error


def atomic_write(path, value):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    fd, temp = tempfile.mkstemp(prefix='.' + path.name, dir=path.parent)
    try:
        with os.fdopen(fd, 'wb') as output:
            output.write(json.dumps(value, ensure_ascii=False, indent=2, sort_keys=True).encode() + b'\n')
            output.flush()
            os.fsync(output.fileno())
        os.replace(temp, path)
        directory = os.open(path.parent, os.O_RDONLY)
        try:
            os.fsync(directory)
        finally:
            os.close(directory)
    finally:
        if os.path.exists(temp):
            os.unlink(temp)


class Manager:
    def __init__(self, home=None, port=None, open_browser=True, timeout=8):
        os.umask(0o077)
        self.home = Path(home).expanduser().resolve() if home else Path.home()
        self.root = self.home / '.local/share/dsh-prototype'
        self.runtime = self.home / '.dsh-prototype-runtime'
        for directory in (self.root, self.runtime, self.root / 'releases'):
            directory.mkdir(mode=0o700, parents=True, exist_ok=True)
        self.pointer_path = self.root / 'current.json'
        self.process_path = self.runtime / 'managed-process.json'
        self.journal_path = self.runtime / 'transaction.json'
        self.state_root = self.home / '.dsh-bridge'
        self.browser = open_browser
        self.timeout = timeout
        self.children = {}
        self.controller_hash = sha(Path(__file__).read_bytes())
        settings_path = self.runtime / 'settings.json'
        settings = self.read_json(settings_path)
        legacy = self.read_json(self.runtime / 'process.json')
        if settings:
            if port is not None and port != settings['port']:
                raise UpdateError('已有地址固定；不能在更新中更换端口和浏览器数据来源')
            self.port = settings['port']
        else:
            parsed = urllib.parse.urlsplit(str(legacy.get('url', '')))
            self.port = port if port is not None else parsed.port if parsed.hostname == '127.0.0.1' and parsed.port else 8765
            if not isinstance(self.port, int) or not 1024 <= self.port <= 65535:
                raise UpdateError('端口无效')
            atomic_write(settings_path, {'port': self.port})
        self.url = f'http://127.0.0.1:{self.port}/'
        self.opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))

    @staticmethod
    def read_json(path):
        if not Path(path).exists():
            return {}
        try:
            value = json.loads(Path(path).read_text())
        except (OSError, ValueError) as error:
            raise UpdateError('控制状态损坏，保留原文件：' + str(path)) from error
        if not isinstance(value, dict):
            raise UpdateError('控制状态格式无效：' + str(path))
        return value

    @contextlib.contextmanager
    def locked(self):
        with (self.runtime / 'manager.lock').open('a') as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            try:
                self.recover()
                yield
            finally:
                fcntl.flock(lock, fcntl.LOCK_UN)

    def request(self, path='', payload=None, token=None, control=None):
        headers = {'X-DSH-Token': token} if token else {}
        if control:
            headers['X-DSH-Control'] = control
        body = None
        if payload is not None:
            headers['Content-Type'] = 'application/json'
            body = canonical(payload)
        request = urllib.request.Request(self.url + path, data=body, headers=headers)
        with self.opener.open(request, timeout=1.5) as response:
            data = response.read(MAX_MEMBER)
        return data

    def health(self):
        try:
            return json.loads(self.request('api/health'))
        except (OSError, ValueError):
            return {}

    def path_for(self, ref):
        name = ref.get('path')
        member_path(name)
        path = self.root / name
        if path.resolve().parent not in (self.root.resolve(), (self.root / 'releases').resolve()):
            raise UpdateError('版本指针路径无效')
        return path

    def legacy_ref(self):
        path = self.root / '17.4.30'
        try:
            if path.is_symlink() or sha((path / 'source/DSH_v17.4.30.html').read_bytes()) != LEGACY_HTML_SHA or sha((path / 'service/dsh_bridge.py').read_bytes()) != LEGACY_SERVICE_SHA:
                return None
        except OSError:
            return None
        return {'version': '17.4.30', 'releaseId': 'legacy-17.4.30', 'path': '17.4.30', 'legacy': True,
                'frontend': 'source/DSH_v17.4.30.html', 'service': 'service/dsh_bridge.py', 'bridgeDataSchema': 1}

    def describe(self, ref):
        if ref.get('legacy'):
            if ref != self.legacy_ref():
                raise UpdateError('旧版安装内容已变更，不自动接管')
            return ref
        manifest = verify_directory(self.path_for(ref), self.controller_hash)
        if manifest['releaseId'] != ref.get('releaseId') or manifest['version'] != ref.get('version'):
            raise UpdateError('版本指针与清单不一致')
        return manifest

    def matches(self, ref):
        if ref.get('legacy'):
            try:
                return sha(self.request()) == LEGACY_HTML_SHA and json.loads(self.request('api/bootstrap')).get('version') == 1
            except (OSError, ValueError):
                return False
        health = self.health()
        return health.get('applicationId') == APP_ID and health.get('releaseId') == ref['releaseId'] and health.get('bridgeDataSchema') == DATA_SCHEMA

    def port_free(self):
        with socket.socket() as probe:
            probe.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                probe.bind(('127.0.0.1', self.port))
                return True
            except OSError:
                return False

    @staticmethod
    def pid_matches(pid, script):
        if not isinstance(pid, int) or pid <= 1:
            return False
        try:
            args = Path(f'/proc/{pid}/cmdline').read_bytes().split(b'\0')
            return str(script.resolve()).encode() in args
        except OSError:
            return False

    def owned(self, ref):
        record = self.read_json(self.process_path)
        if ref.get('legacy') and record.get('releaseId') != ref['releaseId']:
            record = self.read_json(self.runtime / 'process.json')
        script = self.path_for(ref) / self.describe(ref)['service']
        if ref.get('legacy'):
            return record if record.get('url') == self.url and self.pid_matches(record.get('pid'), script) and self.matches(ref) else None
        health = self.health()
        secret = record.get('instanceId')
        return record if record.get('releaseId') == ref['releaseId'] and isinstance(secret, str) and len(secret) == 32 and health.get('instanceId') == sha(secret.encode()) and self.matches(ref) else None

    def stop_ref(self, ref):
        if self.port_free():
            return
        record = self.owned(ref)
        if not record:
            raise UpdateError('端口由其他或未确认归属的服务占用；未停止它')
        if ref.get('legacy'):
            info = json.loads(self.request('api/bootstrap'))
            if any(item.get('status') == 'running' for item in info.get('usage', [])):
                raise UpdateError('仍有模型请求进行中，请结束后再更新')
            os.kill(record['pid'], signal.SIGTERM)
        else:
            info = json.loads(self.request('api/bootstrap'))
            try:
                self.request('api/control/shutdown', {}, info['token'], record['instanceId'])
            except urllib.error.HTTPError as error:
                if error.code == 409:
                    raise UpdateError('仍有模型请求进行中，请结束后再更新') from error
                raise UpdateError('服务没有确认关闭') from error
        deadline = time.monotonic() + self.timeout
        script = self.path_for(ref) / self.describe(ref)['service']
        while time.monotonic() < deadline:
            child = self.children.get(record.get('pid'))
            exited = child.poll() is not None if child else not self.pid_matches(record.get('pid'), script)
            if self.port_free() and exited:
                return
            time.sleep(.05)
        raise UpdateError('服务尚未退出；没有强制杀死或继续更新')

    def start_ref(self, ref):
        info = self.describe(ref)
        if self.matches(ref):
            if not self.owned(ref):
                raise UpdateError('同版本服务未由启动器确认归属；未接管')
            return
        if not self.port_free():
            raise UpdateError('端口已有其他服务；未改端口、未停止它')
        instance = secrets.token_hex(16)
        command = [sys.executable, str(self.path_for(ref) / info['service']), '--port', str(self.port), '--state-dir', str(self.state_root)]
        if not ref.get('legacy'):
            command.extend(['--manifest', str(self.path_for(ref) / 'manifest.json'), '--instance-id', instance])
        with (self.runtime / 'start.log').open('ab') as log:
            process = subprocess.Popen(command, stdin=subprocess.DEVNULL, stdout=log, stderr=log, start_new_session=True, close_fds=True)
        self.children[process.pid] = process
        atomic_write(self.process_path, {'pid': process.pid, 'url': self.url, 'releaseId': ref['releaseId'], 'instanceId': instance})
        deadline = time.monotonic() + self.timeout
        while time.monotonic() < deadline:
            if self.matches(ref) and self.owned(ref):
                return
            if process.poll() is not None:
                break
            time.sleep(.05)
        if process.poll() is None:
            process.terminate()
            try:
                process.wait(timeout=3)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait(timeout=3)
        raise UpdateError('新服务启动／健康检查失败；详细日志在 ' + str(self.runtime / 'start.log'))

    def snapshot(self):
        path = self.runtime / 'snapshots' / secrets.token_hex(12)
        path.mkdir(parents=True, mode=0o700)
        present = []
        for name in ('state.json', 'credentials.json'):
            source = self.state_root / name
            if source.exists():
                if source.is_symlink():
                    raise UpdateError('状态文件是符号链接，不执行更新')
                (path / name).write_bytes(source.read_bytes())
                present.append(name)
        atomic_write(path / 'snapshot.json', {'present': present})
        return str(path.relative_to(self.runtime))

    def restore(self, snapshot):
        member_path(snapshot)
        path = self.runtime / snapshot
        if path.resolve().parent != (self.runtime / 'snapshots').resolve():
            raise UpdateError('快照路径无效')
        saved = self.read_json(path / 'snapshot.json')
        self.state_root.mkdir(mode=0o700, exist_ok=True)
        for name in ('state.json', 'credentials.json'):
            target = self.state_root / name
            if name in saved['present']:
                atomic_write(target, json.loads((path / name).read_text()))
            elif target.exists():
                target.unlink()

    def recover(self):
        journal = self.read_json(self.journal_path)
        if not journal:
            return
        pointer = self.read_json(self.pointer_path)
        new = journal['new']
        if pointer.get('active', {}).get('releaseId') == new['releaseId']:
            self.journal_path.unlink()
            return
        if journal.get('old') and self.matches(journal['old']) and self.owned(journal['old']):
            self.journal_path.unlink()
            return
        if self.matches(new):
            self.stop_ref(new)
        else:
            record = self.read_json(self.process_path)
            if record.get('releaseId') == new['releaseId']:
                pid = record.get('pid')
                child = self.children.get(pid)
                alive = child.poll() is None if child else False
                if not child and isinstance(pid, int) and pid > 1:
                    try: os.kill(pid, 0); alive = True
                    except ProcessLookupError: alive = False
                if alive:
                    script = self.path_for(new) / self.describe(new)['service']
                    identity = bool(child)
                    if not identity:
                        try:
                            command = Path(f'/proc/{pid}/cmdline').read_bytes().split(b'\0')
                            position = command.index(b'--instance-id')
                            identity = str(script.resolve()).encode() in command and command[position + 1] == record['instanceId'].encode()
                        except (OSError, ValueError, IndexError, KeyError): identity = False
                    if not identity:
                        raise UpdateError('候选服务的退出尚未确认，保留恢复记录，不覆盖数据')
                    if child:
                        child.terminate(); child.wait(timeout=3)
                    else:
                        os.kill(pid, signal.SIGTERM)
                        deadline = time.monotonic() + self.timeout
                        while time.monotonic() < deadline and self.pid_matches(pid, script): time.sleep(.05)
                        if self.pid_matches(pid, script):
                            raise UpdateError('候选服务尚未退出，保留恢复记录')
            if not self.port_free():
                raise UpdateError('中断更新期间端口被其他服务占用，保留恢复记录')
        self.restore(journal['snapshot'])
        if journal.get('old'):
            self.start_ref(journal['old'])
        self.journal_path.unlink()

    def install_archive(self, archive):
        manifest = verify_zip(archive, self.controller_hash)
        final = self.root / 'releases' / manifest['version']
        ref = {'version': manifest['version'], 'releaseId': manifest['releaseId'], 'path': 'releases/' + manifest['version']}
        if final.exists():
            existing = verify_directory(final, self.controller_hash)
            if existing['releaseId'] != ref['releaseId']:
                raise UpdateError('相同版本已有不同内容，禁止覆盖；请递增版本')
            return ref, manifest
        staging = Path(tempfile.mkdtemp(prefix='.staging-', dir=self.root / 'releases'))
        try:
            with zipfile.ZipFile(archive) as packed:
                packed.extractall(staging)
            verify_directory(staging, self.controller_hash)
            staging.rename(final)
        finally:
            if staging.exists():
                shutil.rmtree(staging)
        return ref, manifest

    def transition(self, old, new, pointer):
        if old:
            self.stop_ref(old)
        elif not self.port_free():
            raise UpdateError('端口已有其他服务，未停止它')
        try:
            snapshot = self.snapshot()
            journal = {'old': old, 'new': new, 'snapshot': snapshot}
            atomic_write(self.journal_path, journal)
        except Exception as error:
            if old:
                self.start_ref(old)
            raise UpdateError('更新准备失败，原版本已保留：' + str(error)) from error
        try:
            self.start_ref(new)
            atomic_write(self.pointer_path, pointer)
        except Exception as error:
            # os.replace can succeed before directory fsync reports a storage error.
            # Once the pointer names the new release, never restore old data under it.
            if self.read_json(self.pointer_path) == pointer:
                raise UpdateError('新版指针已写入，但磁盘提交确认失败；保留新版服务和恢复记录，请运行 dsh-ui status 核对：' + str(error)) from error
            try:
                if self.matches(new):
                    self.stop_ref(new)
                self.restore(snapshot)
                if old:
                    self.start_ref(old)
                self.journal_path.unlink()
            except Exception as recovery_error:
                raise UpdateError('更新失败，恢复也未确认；原指针与恢复记录保留：' + str(recovery_error)) from error
            raise UpdateError('新版本未启用，已恢复更新前状态' + ('并重启原版本' if old else '') + '：' + str(error)) from error
        self.journal_path.unlink()

    def update(self, archive):
        with self.locked():
            manifest = verify_zip(archive, self.controller_hash)
            new = {'version': manifest['version'], 'releaseId': manifest['releaseId'], 'path': 'releases/' + manifest['version']}
            pointer = self.read_json(self.pointer_path)
            old = pointer.get('active') or self.legacy_ref()
            if old and old['releaseId'] == new['releaseId']:
                self.start_ref(old)
            else:
                if old and new['version'] == old['version']:
                    raise UpdateError('相同版本已有不同内容，禁止覆盖；请递增版本')
                if old and version_tuple(new['version']) <= version_tuple(old['version']):
                    raise UpdateError('更新版本没有递增；回退请使用 dsh-ui rollback')
                if old:
                    base = manifest.get('base', {})
                    if old.get('legacy'):
                        if base.get('version') != '17.4.30' or base.get('frontendSha256') != LEGACY_HTML_SHA:
                            raise UpdateError('工程包不以当前旧版为基线；先安装对应过渡版本')
                    elif base.get('releaseId') != old['releaseId']:
                        raise UpdateError('包的基线与手机当前版本不同；使用当前完整包迭代或依次安装中间版本')
                self.install_archive(archive)
                self.transition(old, new, {'active': new, 'previous': old})
        self.open_url()
        return new

    def start(self):
        with self.locked():
            pointer = self.read_json(self.pointer_path)
            if not pointer.get('active'):
                raise UpdateError('尚未安装完整工程包，请先运行首次安装文件')
            self.start_ref(pointer['active'])
        self.open_url()
        return pointer['active']

    def rollback(self):
        with self.locked():
            pointer = self.read_json(self.pointer_path)
            old, previous = pointer.get('active'), pointer.get('previous')
            if not old or not previous:
                raise UpdateError('没有可回退的上一版')
            self.describe(previous)
            # Compatible schema: preserve latest user data during manual rollback.
            self.transition(old, previous, {'active': previous, 'previous': old})
        self.open_url()
        return previous

    def stop(self):
        with self.locked():
            pointer = self.read_json(self.pointer_path)
            if pointer.get('active'):
                self.stop_ref(pointer['active'])

    def status(self):
        with self.locked():
            pointer = self.read_json(self.pointer_path)
            active = pointer.get('active')
            return {'version': active.get('version') if active else None, 'running': bool(active and self.matches(active)),
                    'url': self.url, 'previousVersion': (pointer.get('previous') or {}).get('version')}

    def open_url(self):
        print('DSH 原型已就绪：' + self.url, flush=True)
        if self.browser:
            command = shutil.which('termux-open-url')
            if command:
                try:
                    result = subprocess.run([command, self.url], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                    if result.returncode:
                        print('浏览器未自动打开，请打开上面的地址。')
                except OSError:
                    print('浏览器未自动打开，请打开上面的地址。')


def main(argv=None):
    parser = argparse.ArgumentParser(description='DSH 固定启动／更新／回退入口')
    parser.add_argument('action', nargs='?', default='start', choices=['start', 'update', 'rollback', 'status', 'stop'])
    parser.add_argument('archive', nargs='?')
    args = parser.parse_args(argv)
    try:
        port_text = os.environ.get('DSH_UI_PORT')
        manager = Manager(port=int(port_text) if port_text else None)
        if args.action == 'update':
            if not args.archive:
                raise UpdateError('请指定完整 ZIP：dsh-ui update /sdcard/Download/DSH_v版本.zip')
            ref = manager.update(args.archive)
            print('当前版本：' + ref['version'])
        elif args.action == 'start':
            print('当前版本：' + manager.start()['version'])
        elif args.action == 'rollback':
            print('已回退至：' + manager.rollback()['version'] + '；当前用户数据保留。')
        elif args.action == 'status':
            print(json.dumps(manager.status(), ensure_ascii=False))
        else:
            manager.stop()
            print('本启动器管理的服务已停止。')
        return 0
    except (UpdateError, OSError, ValueError, KeyError) as error:
        print('操作未完成：' + str(error), file=sys.stderr)
        return 1


if __name__ == '__main__':
    sys.exit(main())
