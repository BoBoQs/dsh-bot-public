#!/usr/bin/env python3
"""Inject bad formal inputs into the real release/sync tools and prove rejection."""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = json.loads((ROOT / 'manifest.json').read_text())
checks = []


def run(root, script, *args):
    return subprocess.run(['python3', str(root / script), *args], capture_output=True, text=True)


with tempfile.TemporaryDirectory(prefix='dsh-maintenance-') as tmp:
    root = Path(tmp)
    files = [MANIFEST['frontend'], 'manifest.json', 'source/motion/motion-policy.js',
             'source/materials/f01-glass.js', 'source/android/app.json', 'source/android/AndroidManifest.xml',
             'source/android/java/io/dsh/customui/MainActivity.java',
             'source/android/java/io/dsh/customui/MotionPolicy.java', 'runtime/manager.py',
             'service/dsh_bridge.py', 'tools/bootstrap.sh', 'docs/VALIDATION.md',
             'AGENTS.md', 'MODULES.md', 'START_HERE.md', 'HANDOFF.md', 'TASKS.md',
             'CHANGELOG.md', 'README.md', 'REQUIREMENTS.md']
    for name in files + [str(p.relative_to(ROOT)) for p in (ROOT / 'tools').glob('*.py')]:
        dest = root / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ROOT / name, dest)
    (root / 'TASKS.md').write_text('Version: ' + MANIFEST['version'] + '\nTask status: complete\n')
    (root / 'HANDOFF.md').write_text('Version: ' + MANIFEST['version'] + '\nRelease status: ready-for-device-test\n')
    page = root / MANIFEST['frontend']
    original = page.read_bytes()
    assert run(root, 'tools/check_frontend.py').returncode == 0
    checks.append('Current production page passes the real guard')
    page.write_bytes(original.replace(b'  </script>', b'function wbD02Geometry() {}\n  </script>', 1))
    result = run(root, 'tools/check_frontend.py')
    assert result.returncode and 'Duplicate top-level owners: wbD02Geometry' in result.stderr + result.stdout
    result = run(root, 'tools/release.py', 'seal')
    assert result.returncode and 'Duplicate top-level owners' in result.stderr
    for script in ['tools/build_ui_bundle.py', 'tools/build_apk.py']:
        args = ['--key-store', '/missing-test-key', '--password-file', '/missing-test-password', '--out', str(root / 'out')]
        if script.endswith('build_apk.py'):
            args += ['--sdk', '/missing-test-sdk']
        result = run(root, script, *args)
        assert result.returncode and 'Duplicate top-level owners' in result.stderr
        assert not (root / 'out').exists()
    checks.append('Duplicate owner is rejected by seal and both package builders before signing/build')
    page.write_bytes(original)
    config = root / 'source/android/app.json'
    saved_config = config.read_bytes()
    changed = json.loads(saved_config)
    changed['versionCode'] += 1
    config.write_text(json.dumps(changed))
    result = run(root, 'tools/check_frontend.py')
    assert result.returncode and 'Native manifest/config mismatch' in result.stderr
    config.write_bytes(saved_config)
    checks.append('Native source/config/manifest drift is rejected')
    page.write_bytes(original.replace(b'      --dsh-motion-large: 400ms;', b'      --dsh-motion-large: 401ms;', 1))
    result = run(root, 'tools/check_frontend.py')
    assert result.returncode and 'Motion policy out of sync' in result.stderr + result.stdout
    checks.append('CSS/native motion drift is rejected')
    page.write_bytes(original)
    module = root / 'source/materials/f01-glass.js'
    module.write_text(module.read_text() + '\n// deliberate stale generated module\n')
    assert run(root, 'tools/sync_f01_glass.py', '--check').returncode
    assert run(root, 'tools/check_frontend.py').returncode
    checks.append('F01 module drift is rejected by sync check and package guard')
    release = json.loads((root / 'manifest.json').read_text())
    release['phase'] = 'released'
    (root / 'manifest.json').write_text(json.dumps(release))
    result = run(root, 'tools/sync_f01_glass.py')
    assert result.returncode and 'Begin a new release' in result.stderr and page.read_bytes() == original
    page.write_bytes(original.replace(b'      --dsh-motion-large: 400ms;', b'      --dsh-motion-large: 401ms;', 1))
    before = page.read_bytes()
    result = run(root, 'tools/sync_motion.py')
    assert result.returncode and 'Begin a new release' in result.stderr and page.read_bytes() == before
    checks.append('Frozen F01 and motion pages cannot be rewritten by sync tools')
    page.write_bytes(original)
    before = hashlib.sha256(page.read_bytes()).hexdigest()
    result = run(root, 'tools/sync_material.py')
    assert result.returncode and 'archived' in result.stderr
    assert before == hashlib.sha256(page.read_bytes()).hexdigest()
    checks.append('Retired material tool refuses activation and leaves formal HTML untouched')
    for needle, replacement in [('<script id="dsh-motion-policy">', '<script id="unknown-owner">'),
                                ('const DSHMotion = (() => {', 'const DSHMotion = (() => { function legacyP4Invalid() {}')]:
        page.write_text(original.decode().replace(needle, replacement, 1))
        assert run(root, 'tools/check_frontend.py').returncode
    checks.append('Unknown script layout and retired implementations are rejected')

report = {'version': MANIFEST['version'], 'checks': checks, 'passed': True}
(ROOT / 'docs/maintenance108-checks.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
print(json.dumps(report, ensure_ascii=False))
