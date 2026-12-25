#!/data/data/com.termux/files/usr/bin/bash
set -eu
umask 077
if ! command -v python3 >/dev/null 2>&1; then
    if ! command -v pkg >/dev/null 2>&1; then
        printf '%s\n' '请在 Termux 中运行。' >&2
        exit 1
    fi
    printf '%s\n' '首次安装：补齐 Python……'
    pkg install -y python
fi
python3 - "$0" <<'DSH_BOOTSTRAP_PY'
import base64
import hashlib
import io
import json
import os
from pathlib import Path
import runpy
import shlex
import tempfile
import zipfile
import sys

os.umask(0o077)
try:
    payload = Path(sys.argv[1]).read_bytes().split(b'\n__DSH_PAYLOAD__\n', 1)[1]
    packed = base64.b64decode(payload)
    if hashlib.sha256(packed).hexdigest() != '__ARCHIVE_SHA256__':
        raise RuntimeError('安装文件损坏，请重新下载。')
    with zipfile.ZipFile(io.BytesIO(packed)) as archive:
        code = archive.read('runtime/manager.py')
    root = Path.home() / '.local/share/dsh-prototype'
    target = root / 'controller/manager.py'
    if target.exists() and (target.is_symlink() or target.read_bytes() != code):
        raise RuntimeError('现有控制器内容不同，保留原文件；控制器升级需要独立迁移方案。')
    command_dir = Path(os.environ.get('PREFIX', '')) / 'bin'
    shortcut = command_dir / 'dsh-ui' if os.environ.get('PREFIX') and command_dir.is_dir() and os.access(command_dir, os.W_OK) else Path.home() / 'dsh-ui'
    marker = '# DSH prototype managed launcher v1'
    if shortcut.exists() and (shortcut.is_symlink() or marker not in shortcut.read_text()):
        raise RuntimeError('同名启动命令已有其他内容，未覆盖。')
    with tempfile.TemporaryDirectory(prefix='dsh-bootstrap-') as temporary:
        temporary = Path(temporary)
        package = temporary / 'package.zip'; package.write_bytes(packed)
        module = temporary / 'manager.py'; module.write_bytes(code)
        api = runpy.run_path(str(module))
        api['verify_zip'](package, hashlib.sha256(code).hexdigest())
        port_text = os.environ.get('DSH_UI_PORT')
        manager = api['Manager'](port=int(port_text) if port_text else None)
        manager.update(package)
    target.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    fd, staging = tempfile.mkstemp(prefix='.manager-', dir=target.parent)
    try:
        with os.fdopen(fd, 'wb') as output:
            output.write(code); output.flush(); os.fsync(output.fileno())
        os.replace(staging, target)
    finally:
        if os.path.exists(staging): os.unlink(staging)
    launcher = '#!/data/data/com.termux/files/usr/bin/bash\n' + marker + '\nexec python3 ' + shlex.quote(str(target)) + ' "$@"\n'
    fd, staging = tempfile.mkstemp(prefix='.dsh-ui-', dir=shortcut.parent)
    try:
        with os.fdopen(fd, 'w') as output:
            output.write(launcher); output.flush(); os.fsync(output.fileno())
        os.chmod(staging, 0o700)
        os.replace(staging, shortcut)
    finally:
        if os.path.exists(staging): os.unlink(staging)
    print('安装完成。以后启动：' + ('dsh-ui' if shortcut.parent == command_dir else 'bash ~/dsh-ui'))
    print('后续更新：dsh-ui update /sdcard/Download/DSH_v新版本.zip')
except Exception as error:
    print('安装未完成：' + str(error), file=sys.stderr)
    sys.exit(1)
DSH_BOOTSTRAP_PY
exit 0
