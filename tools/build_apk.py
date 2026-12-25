#!/usr/bin/env python3
"""Build the small Android host with official SDK tools; no Gradle dependencies.

Signing uses devkey/ (the shared development key) or a file outside the project. The official UI is embedded; APIs stay local HTTP.
"""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile
import xml.etree.ElementTree as ET
import zipfile

ROOT = Path(__file__).resolve().parent.parent
ANDROID = ROOT / 'source/android'
NS = '{http://schemas.android.com/apk/res/android}'


def run(args):
    subprocess.run([str(a) for a in args], check=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--sdk', required=True, type=Path)
    parser.add_argument('--key-store', default=ROOT / 'devkey/dsh-ui.p12', type=Path)
    parser.add_argument('--password-file', default=ROOT / 'devkey/password.txt', type=Path)
    parser.add_argument('--alias', default='dsh-ui')
    parser.add_argument('--out', required=True, type=Path)
    args = parser.parse_args()
    from check_frontend import check
    check(ROOT)
    config = json.loads((ANDROID / 'app.json').read_text())
    release = json.loads((ROOT / 'manifest.json').read_text())
    assert config['versionName'] == release['version']
    frontend = ROOT / release['frontend']
    assert frontend.is_file()
    manifest = ET.parse(ANDROID / 'AndroidManifest.xml').getroot()
    assert manifest.get('package') == config['applicationId']
    assert manifest.get(NS+'versionName') == config['versionName']
    assert int(manifest.get(NS+'versionCode')) == config['versionCode']
    sdk = args.sdk.resolve()
    platform = sdk / f'platforms/android-{config["compileApi"]}/android.jar'
    tools = sdk / 'build-tools/36.0.0'
    for p in [platform, tools/'aapt2', tools/'zipalign', tools/'lib/d8.jar',
              tools/'lib/apksigner.jar', args.key_store, args.password_file]:
        if not p.is_file(): parser.error('Missing required file: '+str(p))
    for p in [args.key_store.resolve(), args.password_file.resolve()]:
        if p.is_relative_to(ROOT) and not p.is_relative_to((ROOT / 'devkey').resolve()): parser.error('Signing material must be outside the project or in devkey/')
    args.out.mkdir(parents=True, exist_ok=True)
    output = args.out / f'DSH_UI_v{config["versionName"]}.apk'
    with tempfile.TemporaryDirectory(prefix='dsh-apk-') as temporary:
        temp = Path(temporary)
        generated, classes, dex, assets = temp/'generated', temp/'classes', temp/'dex', temp/'assets'
        for p in [generated, classes, dex, assets]: p.mkdir()
        (assets/'index.html').write_bytes(frontend.read_bytes())
        (assets/'ui.json').write_text(json.dumps({'version':release['version'],
            'frontend':release['frontend'],'sha256':hashlib.sha256(frontend.read_bytes()).hexdigest()}))
        run([tools/'aapt2', 'compile', '--dir', ANDROID/'res', '-o', temp/'resources.zip'])
        run([tools/'aapt2', 'link', '-I', platform, '--manifest', ANDROID/'AndroidManifest.xml',
             '--java', generated, '--min-sdk-version', config['minimumApi'],
             '--target-sdk-version', config['targetApi'], '-A', assets, '-o', temp/'resources.apk',
             temp/'resources.zip'])
        sources = sorted((ANDROID/'java').rglob('*.java')) + sorted(generated.rglob('*.java'))
        run(['java', '-m', 'jdk.compiler/com.sun.tools.javac.Main', '--release', '8',
             '-encoding', 'UTF-8', '-classpath', platform, '-d', classes, *sources])
        with zipfile.ZipFile(temp/'classes.jar', 'w') as jar:
            for p in sorted(classes.rglob('*.class')): jar.write(p, p.relative_to(classes).as_posix())
        run(['java', '-cp', tools/'lib/d8.jar', 'com.android.tools.r8.D8', '--release',
             '--min-api', config['minimumApi'], '--lib', platform, '--output', dex, temp/'classes.jar'])
        with zipfile.ZipFile(temp/'resources.apk') as initial, zipfile.ZipFile(temp/'unsigned.apk','w') as apk:
            for entry in initial.infolist(): apk.writestr(entry, initial.read(entry.filename))
            for p in sorted(dex.glob('*.dex')): apk.write(p, p.name, compress_type=zipfile.ZIP_DEFLATED)
        run([tools/'zipalign', '-f', '-p', '4', temp/'unsigned.apk', temp/'aligned.apk'])
        run(['java', '-jar', tools/'lib/apksigner.jar', 'sign', '--ks', args.key_store,
             '--ks-key-alias', args.alias, '--ks-pass', 'file:'+str(args.password_file.resolve()),
             '--out', output, temp/'aligned.apk'])
        run(['java', '-jar', tools/'lib/apksigner.jar', 'verify', '--verbose', '--print-certs', output])
        run([tools/'zipalign', '-c', '-p', '4', output])
    digest = hashlib.sha256(output.read_bytes()).hexdigest()
    (args.out/(output.name+'.sha256')).write_text(digest+'  '+output.name+'\n')
    print(json.dumps({'apk':str(output.resolve()),'bytes':output.stat().st_size,
                      'sha256':digest,'appVersion':config['versionName'],'android_device_tested':False}))


if __name__ == '__main__': main()
