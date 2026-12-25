#!/usr/bin/env python3
"""Create a signed UI-only ZIP from the one formal frontend; no APK recompilation."""
import argparse
import hashlib
import json
from pathlib import Path
import zipfile

ROOT = Path(__file__).resolve().parent.parent


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--key-store', default=ROOT / 'devkey/dsh-ui.p12', type=Path)
    parser.add_argument('--password-file', default=ROOT / 'devkey/password.txt', type=Path)
    parser.add_argument('--minimum-apk-code', type=int)
    parser.add_argument('--out', required=True, type=Path)
    args = parser.parse_args()
    from check_frontend import check
    check(ROOT)
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import padding, rsa
    from cryptography.hazmat.primitives.serialization import pkcs12

    for path in [args.key_store, args.password_file]:
        resolved = path.resolve()
        if resolved.is_relative_to(ROOT) and not resolved.is_relative_to((ROOT / 'devkey').resolve()): parser.error('Signing files must be outside the project or in devkey/')
    manifest = json.loads((ROOT / 'manifest.json').read_text())
    config = json.loads((ROOT / 'source/android/app.json').read_text())
    html = (ROOT / manifest['frontend']).read_bytes()
    assert 0 < len(html) <= 6 * 1024 * 1024
    major, minor, patch = map(int, manifest['version'].split('.'))
    code = major * 100000 + minor * 1000 + patch
    minimum = args.minimum_apk_code or config['uiMinimumApkVersionCode']
    assert 0 < minimum <= code
    metadata = {'format': 'dsh-ui-bundle-1', 'applicationId': config['applicationId'],
                'version': manifest['version'], 'versionCode': code,
                'minimumApkVersionCode': minimum, 'nativeImeProtocol': config['nativeImeProtocol'],
                'uiUpdateProtocol': config['uiUpdateProtocol'], 'bridgeProtocol': manifest['bridgeProtocol'],
                'bridgeDataSchema': manifest['bridgeDataSchema'], 'sha256': hashlib.sha256(html).hexdigest()}
    properties = ''.join(f'{key}={value}\n' for key, value in metadata.items()).encode('ascii')
    key, cert, _ = pkcs12.load_key_and_certificates(args.key_store.read_bytes(), args.password_file.read_bytes().strip())
    assert isinstance(key, rsa.RSAPrivateKey) and cert is not None
    assert key.public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo) == cert.public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)
    identity = json.loads((ROOT / 'source/android/signing.json').read_text())
    if cert.fingerprint(hashes.SHA256()).hex() != identity['certificateSha256']:
        parser.error('Signing certificate differs from the existing APK identity; use the original signing backup')
    signature = key.sign(properties, padding.PKCS1v15(), hashes.SHA256())
    args.out.mkdir(parents=True, exist_ok=True)
    output = args.out / f'DSH_UI_v{manifest["version"]}.zip'
    with zipfile.ZipFile(output, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as package:
        for name, data in [('index.html', html), ('ui.properties', properties), ('signature.bin', signature)]:
            entry = zipfile.ZipInfo(name, (2020, 1, 1, 0, 0, 0)); entry.compress_type = zipfile.ZIP_DEFLATED
            entry.external_attr = 0o100644 << 16; package.writestr(entry, data)
    digest = hashlib.sha256(output.read_bytes()).hexdigest()
    (args.out / (output.name + '.sha256')).write_text(digest + '  ' + output.name + '\n')
    print(json.dumps({'uiPackage': str(output.resolve()), 'bytes': output.stat().st_size,
                      'version': manifest['version'], 'minimumApkVersionCode': minimum, 'sha256': digest}))


if __name__ == '__main__': main()
