#!/usr/bin/env python3
"""Rebuildable manifest, handoff and release tools; Python standard library only."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import zipfile

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from runtime.manager import (APP_ID, CONTROLLER_VERSION, DATA_SCHEMA, PROTOCOL, UpdateError,
                             atomic_write, release_id, sha, verify_directory, verify_zip, version_tuple)

ROOT_FILES = {'START_HERE.md', 'AGENTS.md', 'HANDOFF.md', 'TASKS.md', 'MODULES.md',
              'REQUIREMENTS.md', 'CHANGELOG.md', 'README.md'}
ROOT_ALLOWED = ROOT_FILES | {'AGENT_BRIEF.md', 'LICENSE', 'CONTRIBUTORS.md', '.gitignore'}
DIRS = {'source', 'service', 'runtime', 'tools', 'tests', 'docs', 'dist', 'assets'}
HISTORY_HEADER = '# 版本历史摘要\n\n工程内只保留当前状态；每次 begin 把上一版的发布记录追加到本文件。更早的完整材料在工程外的历史包（DSH_history_through_17.4.135.zip），需要考古时才查，不要交给 AI。\n'


def collect(root):
    result = {}
    for path in sorted(root.rglob('*')):
        relative = path.relative_to(root)
        if any(p in ('__pycache__', '.git', '.pytest_cache') for p in relative.parts) or path.suffix == '.pyc':
            continue
        if relative.parts[0] == 'scratch':
            continue  # one-off checks and test output: never packaged
        if relative.parts[0] == 'docs' and path.suffix in ('.json', '.log', '.patch') and path.name != 'BASELINE.json':
            continue  # generated test evidence: summarise in docs/VALIDATION.md instead
        if path.is_symlink():
            raise UpdateError('工程内不能打包符号链接：' + str(relative))
        if not path.is_file() or relative.as_posix() == 'manifest.json':
            continue
        if (len(relative.parts) == 1 and path.name not in ROOT_ALLOWED) or (len(relative.parts) > 1 and relative.parts[0] not in DIRS):
            raise UpdateError('工程根中有未分类文件，先核对是否私有数据：' + str(relative))
        result[relative.as_posix()] = sha(path.read_bytes())
    return result


def handoff(root, manifest, ready=False):
    for name in ROOT_FILES:
        if not (root / name).is_file():
            raise UpdateError('缺少交接文件：' + name)
    limits = {'START_HERE.md': 40, 'AGENTS.md': 100, 'HANDOFF.md': 80, 'TASKS.md': 100, 'MODULES.md': 85}
    for name, limit in limits.items():
        if len((root / name).read_text().splitlines()) > limit:
            raise UpdateError(name + ' 过长，请将历史过程归档')
    version = manifest['version']
    for name in ('HANDOFF.md', 'TASKS.md', 'CHANGELOG.md', 'README.md'):
        text = (root / name).read_text()
        if not re.search(r'^Version: ' + re.escape(version) + r'$', text, re.M):
            raise UpdateError(name + ' 的当前版本与清单不一致')
    frontend = manifest['frontend']
    if frontend != f'source/DSH_v{version}.html':
        raise UpdateError('正式 HTML 文件名与版本不一致')
    html = (root / frontend).read_text()
    if not re.search(r'<title>[^<]*v' + re.escape(version) + r'</title>', html):
        raise UpdateError('页面标题版本不一致')
    for symbol in ('openSpaceOverview', 'closeSpaceOverview', 'handleTopBarPointerDown', 'renderF01FocusState', 'showA04Project',
                   'openA04Overview', 'initializeWorkbench', 'wbStartBridge'):
        if len(re.findall(r'\bfunction\s+' + symbol + r'\s*\(', html)) != 1:
            raise UpdateError('核心 owner 定义丢失或重复：' + symbol)
    for name in ('service/dsh_bridge.py', 'runtime/manager.py', 'tools/release.py', 'tools/bootstrap.sh'):
        if not (root / name).is_file():
            raise UpdateError('缺少可重建源码：' + name)
    if ready:
        if 'Task status: complete' not in (root / 'TASKS.md').read_text() or 'Release status: ready-for-device-test' not in (root / 'HANDOFF.md').read_text():
            raise UpdateError('任务或交接尚未完成；先更新真实状态与证据再封版')
        if not (root / 'docs/VALIDATION.md').is_file():
            raise UpdateError('缺少本轮验证记录')


def load(root):
    return json.loads((root / 'manifest.json').read_text())


def verify(root, working=False):
    manifest = load(root)
    handoff(root, manifest)
    if working:
        before = manifest.get('files', {})
        after = collect(root)
        changes = [p for p in sorted(set(before) | set(after)) if before.get(p) != after.get(p)]
        print('当前版本：' + manifest['version'] + '；实际修改／新增／缺失文件：')
        for path in changes:
            print('  ' + path)
        return changes
    verified = verify_directory(root)
    if set(collect(root)) != set(verified['files']):
        raise UpdateError('工程中有清单外文件，先核对是否属于本輪修改')
    print('完整包与交接校验通过：' + manifest['version'] + ' / ' + manifest['releaseId'])
    return verified


def begin(root, version):
    old = verify(root)
    if version_tuple(version) <= version_tuple(old['version']):
        raise UpdateError('新版本必须递增数字')
    history = root / 'docs/HISTORY.md'
    previous = [line for line in (root / 'CHANGELOG.md').read_text(encoding='utf-8').splitlines()
                if not line.startswith(('# ', 'Version:', '上一轮记录见', '历史见'))]
    text = history.read_text(encoding='utf-8') if history.exists() else HISTORY_HEADER
    if '## ' + old['version'] not in text:
        history.write_text(text.rstrip('\n') + '\n\n' + ('\n'.join(previous).strip() or '## ' + old['version']) + '\n', encoding='utf-8')
    for stale in (root / 'dist').glob('DSH_UI_v*.zip*'):
        stale.unlink()  # git-like: only the current version's deliverables stay in the tree
    source = root / old['frontend']
    frontend = f'source/DSH_v{version}.html'
    target = root / frontend
    if target.exists():
        raise UpdateError('新版本 HTML 已存在，请先核对中断状态')
    html, replacements = re.subn(r'v' + re.escape(old['version']) + r'(?![\d.])', 'v' + version, source.read_text())
    if not replacements:
        raise UpdateError('正式 HTML 中没有找到上一版版本字符串：v' + old['version'])
    target.write_text(html)
    source.unlink()
    manifest = {**old, 'version': version, 'frontend': frontend, 'phase': 'working',
                'base': {'version': old['version'], 'releaseId': old['releaseId']}, 'releaseId': None}
    atomic_write(root / 'manifest.json', manifest)
    (root / 'HANDOFF.md').write_text(f'''# 当前交接状态

Version: {version}
Release status: working

- 基线：{old['version']} / {old['releaseId']}。
- 已完成：完整包校验、归档上一轮、分配新数字版本；正式 HTML 仅更新版本。
- 新需求：待接手模型按用户聊天记录写入 TASKS。
- 下一步：定位模块、实施需求并验证，再更新交接状态。
- 未验收：Android 真机、真实账号；不得继承旧测试当本轮通过。
''')
    (root / 'TASKS.md').write_text(f'''# 当前任务

Version: {version}
Task status: in-progress

本轮用户需求：待接手模型写入。

实施范围、验收条件、实际完成位置与相关测试：待按真实工作更新。
长期待办见 REQUIREMENTS 与上一轮归档，不能在本轮自行夹带。
''')
    changelog = f'# 发布记录\n\nVersion: {version}\n\n## {version}（进行中）\n\n基线：{old["version"]} / {old["releaseId"]}。本轮改动和验证待据实填写。\n\n历史见 `docs/HISTORY.md`。\n'
    (root / 'CHANGELOG.md').write_text(changelog)
    readme = (root / 'README.md').read_text().replace('DSH ' + old['version'] + ' 使用说明', 'DSH ' + version + ' 使用说明')
    readme = re.sub(r'^Version: .*$', 'Version: ' + version, readme, count=1, flags=re.M)
    readme = readme.replace('DSH_UI_v' + old['version'] + '.zip', 'DSH_UI_v' + version + '.zip')
    # Current install command follows the release; the update example points to the next numeric patch.
    next_example = '.'.join(str(n) for n in (*version_tuple(version)[:2], version_tuple(version)[2] + 1))
    readme = re.sub(r'python tools/release.py begin [0-9.]+', 'python tools/release.py begin ' + next_example, readme)
    (root / 'README.md').write_text(readme)
    (root / 'docs/VALIDATION.md').write_text('# 本轮验证记录\n\n本轮尚未验证；历史证据已归档。记录实际命令、环境、结果和未覆盖项。\n')
    print('已开始工作版本：' + version + '；先记录用户需求，再修改源码。')


def build_ui(root):
    out = root / 'dist'
    out.mkdir(exist_ok=True)
    for stale in out.glob('DSH_UI_v*.zip*'):
        stale.unlink()
    result = subprocess.run([sys.executable, str(root / 'tools/build_ui_bundle.py'), '--out', str(out)], capture_output=True, text=True)
    if result.returncode:
        raise UpdateError('界面包签名失败（环境不能签名时用 seal --unsigned，并在 HANDOFF 写明未签名）：' + (result.stderr.strip().splitlines() or ['未知错误'])[-1])


def seal(root, unsigned=False):
    manifest = load(root)
    handoff(root, manifest, ready=True)
    from check_frontend import check
    check(root)
    if manifest.get('phase') == 'released':
        try:
            verify(root)
            return manifest
        except UpdateError as error:
            raise UpdateError('已封版内容有变更；先 begin 新版本，不能重写同版本') from error
    if unsigned:
        for stale in (root / 'dist').glob('DSH_UI_v*.zip*'):
            stale.unlink()
    else:
        build_ui(root)
    manifest['phase'] = 'released'
    manifest['files'] = collect(root)
    manifest['releaseId'] = release_id(manifest)
    atomic_write(root / 'manifest.json', manifest)
    verify(root)
    return manifest


def write_archive(root, path):
    manifest = load(root)
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for name in sorted(set(manifest['files']) | {'manifest.json'}):
            entry = zipfile.ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            entry.compress_type = zipfile.ZIP_DEFLATED
            entry.external_attr = 0o100600 << 16
            archive.writestr(entry, (root / name).read_bytes())


def prune_deliverables(output, keep):
    """交付目录只保留最近 keep 代版本（zip / sha256 / sh 一并清理）。"""
    groups = {}
    for path in output.glob('DSH_v*.zip'):
        version = path.name[len('DSH_v'):-len('.zip')]
        try:
            groups.setdefault(version_tuple(version), []).append(version)
        except (TypeError, ValueError):
            continue
    for index, key in enumerate(sorted(groups, reverse=True)):
        if index < keep:
            continue
        for version in groups[key]:
            for suffix in ('.zip', '.sha256', '.sh'):
                stale = output / ('DSH_v' + version + suffix)
                if stale.is_file():
                    stale.unlink()


def build(root, output):
    manifest = verify(root)
    output.mkdir(parents=True, exist_ok=True)
    name = 'DSH_v' + manifest['version']
    archive = output / (name + '.zip')
    write_archive(root, archive)
    verify_zip(archive)
    packed = archive.read_bytes()
    digest = sha(packed)
    (output / (name + '.sha256')).write_text(digest + '  ' + archive.name + '\n')
    prune_deliverables(output, 3)
    header = (root / 'tools/bootstrap.sh').read_text().replace('__ARCHIVE_SHA256__', digest)
    (output / (name + '.sh')).write_text(header + '\n__DSH_PAYLOAD__\n' + base64.encodebytes(packed).decode())
    print('已生成：' + str(archive))
    print('ZIP SHA-256：' + digest)


def main():
    parser = argparse.ArgumentParser(description='DSH 工程包交接、版本和发布工具')
    sub = parser.add_subparsers(dest='action', required=True)
    check = sub.add_parser('verify'); check.add_argument('root', nargs='?', default=str(ROOT)); check.add_argument('--working', action='store_true')
    start = sub.add_parser('begin'); start.add_argument('version')
    sealer = sub.add_parser('seal'); sealer.add_argument('--unsigned', action='store_true')
    pack = sub.add_parser('build'); pack.add_argument('--out', default=str(ROOT.parent / 'deliverables'))
    args = parser.parse_args()
    try:
        if args.action == 'verify': verify(Path(args.root).resolve(), args.working)
        elif args.action == 'begin': begin(ROOT, args.version)
        elif args.action == 'seal': seal(ROOT, args.unsigned)
        else: build(ROOT, Path(args.out).resolve())
        return 0
    except (UpdateError, OSError, ValueError, KeyError) as error:
        print('未完成：' + str(error), file=sys.stderr)
        return 1


if __name__ == '__main__':
    sys.exit(main())
