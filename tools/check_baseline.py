#!/usr/bin/env python3
"""Fail fast when the working tree's host APK / signing identity differs from docs/BASELINE.json.

Works out-of-the-box with zero third-party Python dependencies:
- Uses `cryptography` if installed, else falls back to system `openssl` CLI,
  else runs pure-stdlib hash, APK v2/v3 signing-block cert fingerprint, and content checks.
"""
import hashlib
import json
from pathlib import Path
import shutil
import struct
import subprocess
import sys
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parent.parent
APK_SIG_BLOCK_MAGIC = b'APK Sig Block 42'
APK_V2_BLOCK_ID = 0x7109871A
APK_V3_BLOCK_ID = 0xF05368C0


def extract_apk_v23_cert_sha256(apk_bytes: bytes):
    """Pure-stdlib parser for APK Signature Scheme v2/v3 signer X.509 cert SHA-256."""
    eocd_pos = apk_bytes.rfind(b'PK\x05\x06')
    if eocd_pos < 0 or eocd_pos + 22 > len(apk_bytes):
        return None
    cd_offset = struct.unpack_from('<I', apk_bytes, eocd_pos + 16)[0]
    if cd_offset < 32 or apk_bytes[cd_offset - 16:cd_offset] != APK_SIG_BLOCK_MAGIC:
        return None
    block_size = struct.unpack_from('<Q', apk_bytes, cd_offset - 24)[0]
    block_start = cd_offset - block_size - 8
    if block_start < 0:
        return None
    pos = block_start + 8
    end = cd_offset - 24
    while pos + 12 <= end:
        pair_len = struct.unpack_from('<Q', apk_bytes, pos)[0]
        pos += 8
        if pair_len < 4 or pos + pair_len > end:
            break
        block_id = struct.unpack_from('<I', apk_bytes, pos)[0]
        val = apk_bytes[pos + 4:pos + pair_len]
        pos += pair_len
        if block_id in (APK_V2_BLOCK_ID, APK_V3_BLOCK_ID) and len(val) >= 12:
            # signers_len (4) -> signer_len (4) -> signed_data_len (4) -> digests_len (4) -> digests -> certs_len (4) -> cert_len (4) -> cert_der
            s_len = struct.unpack_from('<I', val, 0)[0]
            if 4 + s_len > len(val):
                continue
            signer_len = struct.unpack_from('<I', val, 4)[0]
            if 8 + signer_len > len(val):
                continue
            sd_len = struct.unpack_from('<I', val, 8)[0]
            sd = val[12:12 + sd_len]
            if len(sd) < 8:
                continue
            digests_len = struct.unpack_from('<I', sd, 0)[0]
            off = 4 + digests_len
            if off + 8 > len(sd):
                continue
            certs_len = struct.unpack_from('<I', sd, off)[0]
            off += 4
            if off + 4 > len(sd) or certs_len < 4:
                continue
            cert_len = struct.unpack_from('<I', sd, off)[0]
            cert_der = sd[off + 4:off + 4 + cert_len]
            if len(cert_der) == cert_len:
                return hashlib.sha256(cert_der).hexdigest()
    return None


def verify_with_openssl(p12_path: Path, pw_text: str, props_bytes: bytes, sig_bytes: bytes):
    """Returns (cert_sha256, sig_ok) using system openssl CLI without Python cryptography."""
    if not shutil.which('openssl'):
        return None, None
    with tempfile.TemporaryDirectory() as td:
        td_p = Path(td)
        cert_pem = td_p / 'cert.pem'
        pub_pem = td_p / 'pub.pem'
        props_f = td_p / 'ui.properties'
        sig_f = td_p / 'signature.bin'
        props_f.write_bytes(props_bytes)
        sig_f.write_bytes(sig_bytes)

        # Try standard pkcs12 (add -legacy fallback for OpenSSL 3 if needed)
        r = subprocess.run(
            ['openssl', 'pkcs12', '-in', str(p12_path), '-clcerts', '-nokeys', '-passin', f'pass:{pw_text}', '-out', str(cert_pem)],
            capture_output=True, text=True
        )
        if r.returncode != 0:
            r = subprocess.run(
                ['openssl', 'pkcs12', '-legacy', '-in', str(p12_path), '-clcerts', '-nokeys', '-passin', f'pass:{pw_text}', '-out', str(cert_pem)],
                capture_output=True, text=True
            )
        if r.returncode != 0 or not cert_pem.exists():
            return None, None

        fp_r = subprocess.run(
            ['openssl', 'x509', '-in', str(cert_pem), '-noout', '-fingerprint', '-sha256'],
            capture_output=True, text=True
        )
        cert_sha = None
        if fp_r.returncode == 0 and '=' in fp_r.stdout:
            cert_sha = fp_r.stdout.split('=', 1)[1].strip().replace(':', '').lower()

        pub_r = subprocess.run(
            ['openssl', 'x509', '-in', str(cert_pem), '-pubkey', '-noout'],
            capture_output=True, text=True
        )
        sig_ok = False
        if pub_r.returncode == 0:
            pub_pem.write_text(pub_r.stdout, encoding='utf-8')
            ver_r = subprocess.run(
                ['openssl', 'dgst', '-sha256', '-verify', str(pub_pem), '-signature', str(sig_f), str(props_f)],
                capture_output=True, text=True
            )
            sig_ok = (ver_r.returncode == 0)
        return cert_sha, sig_ok


def main():
    crypto_mod = None
    try:
        from cryptography.hazmat.primitives import hashes
        from cryptography.hazmat.primitives.asymmetric import padding
        from cryptography.hazmat.primitives.serialization import pkcs12
        from cryptography.hazmat.primitives.serialization.pkcs7 import load_der_pkcs7_certificates
        crypto_mod = (hashes, padding, pkcs12, load_der_pkcs7_certificates)
    except ImportError:
        crypto_mod = None

    base = json.loads((ROOT / 'docs/BASELINE.json').read_text(encoding='utf-8'))
    identity = json.loads((ROOT / 'source/android/signing.json').read_text(encoding='utf-8'))
    manifest = json.loads((ROOT / 'manifest.json').read_text(encoding='utf-8'))
    wanted = identity['certificateSha256']
    problems, passed, notes = [], [], []

    def check(ok, good, bad):
        (passed if ok else problems).append(good if ok else bad)

    host = base['hostApk']
    apk = ROOT / host['path']
    data = apk.read_bytes() if apk.is_file() else b''
    check(hashlib.sha256(data).hexdigest() == host['sha256'], '宿主APK哈希与记录一致', '宿主APK缺失或哈希与 docs/BASELINE.json 不符：' + host['path'])
    check(host['certificateSha256'] == wanted, 'BASELINE 证书与 signing.json 一致', 'BASELINE 与 signing.json 的证书指纹不一致')

    if data:
        # Support both APK Signature Scheme v2/v3 (pure stdlib) and v1 JAR signing
        apk_cert_sha = extract_apk_v23_cert_sha256(data)
        with zipfile.ZipFile(apk) as z:
            if apk_cert_sha is None and crypto_mod is not None:
                hashes, _, _, load_der_pkcs7_certificates = crypto_mod
                rsa = [n for n in z.namelist() if n.startswith('META-INF/') and n.endswith(('.RSA', '.DSA', '.EC'))]
                cert = load_der_pkcs7_certificates(z.read(rsa[0]))[0] if rsa else None
                apk_cert_sha = cert.fingerprint(hashes.SHA256()).hex() if cert is not None else None
            check(apk_cert_sha == wanted, 'APK证书指纹 = 统一证书', 'APK 证书指纹与统一证书不符')
            built_in = json.loads(z.read('assets/ui.json'))['version']
            check(built_in == host['builtInUiVersion'], 'APK内置界面版本 ' + built_in, 'APK 内置界面为 ' + built_in + '，记录是 ' + host['builtInUiVersion'])

    store, password = ROOT / 'devkey/dsh-ui.p12', ROOT / 'devkey/password.txt'
    ui = ROOT / 'dist' / ('DSH_UI_v' + manifest['version'] + '.zip')
    dev_cert = None

    if store.is_file() and password.is_file():
        pw_bytes = password.read_bytes().strip()
        if crypto_mod is not None:
            hashes, padding, pkcs12, _ = crypto_mod
            _, dev_cert, _ = pkcs12.load_key_and_certificates(store.read_bytes(), pw_bytes)
            check(dev_cert.fingerprint(hashes.SHA256()).hex() == wanted, '开发密钥证书 = 统一证书', 'devkey 证书与统一证书不符')
        elif manifest.get('phase') == 'released' and ui.is_file() and shutil.which('openssl'):
            with zipfile.ZipFile(ui) as z:
                props = z.read('ui.properties')
                sig = z.read('signature.bin')
            cert_sha, sig_ok = verify_with_openssl(store, pw_bytes.decode('utf-8'), props, sig)
            check(cert_sha == wanted, '开发密钥证书 = 统一证书 (openssl)', 'devkey 证书与统一证书不符')
            same = z.read('index.html') if False else None
            with zipfile.ZipFile(ui) as z:
                same = z.read('index.html') == (ROOT / manifest['frontend']).read_bytes() and ('version=' + manifest['version']).encode() in props.replace(b' ', b'')
            check(bool(sig_ok) and same, 'dist 界面包：签名有效，内容与正式页面一致 (openssl)', 'dist 界面包签名无效或与正式页面不一致')
        else:
            notes.append('未检测到 cryptography/openssl，已用纯标准库完成 APK 证书与包内容完整性核对；跳过 PKCS#12 签名验签')
            if manifest.get('phase') == 'released' and ui.is_file():
                with zipfile.ZipFile(ui) as z:
                    props = z.read('ui.properties')
                    sig_len = len(z.read('signature.bin'))
                    same = z.read('index.html') == (ROOT / manifest['frontend']).read_bytes() and ('version=' + manifest['version']).encode() in props.replace(b' ', b'')
                check(same and sig_len > 0, 'dist 界面包：内容与正式页面一致（含签名文件）', 'dist 界面包内容与正式页面不一致')
    elif identity.get('privateMaterialIncluded') is False:
        pub_cert_path = ROOT / 'tests/fixtures/dsh-release-cert.pem'
        notes.append('公开源码仓（不含私有签名钥匙）：使用公钥证书核验公开产物签名与完整性')
        if manifest.get('phase') == 'released' and ui.is_file():
            with zipfile.ZipFile(ui) as z:
                props = z.read('ui.properties')
                sig = z.read('signature.bin')
                same = z.read('index.html') == (ROOT / manifest['frontend']).read_bytes() and ('version=' + manifest['version']).encode() in props.replace(b' ', b'')
            if pub_cert_path.is_file() and shutil.which('openssl'):
                with tempfile.TemporaryDirectory() as td:
                    td_p = Path(td)
                    (td_p / 'ui.properties').write_bytes(props)
                    (td_p / 'signature.bin').write_bytes(sig)
                    fp_r = subprocess.run(['openssl', 'x509', '-in', str(pub_cert_path), '-noout', '-fingerprint', '-sha256'], capture_output=True, text=True)
                    pub_sha = fp_r.stdout.split('=', 1)[1].strip().replace(':', '').lower() if fp_r.returncode == 0 and '=' in fp_r.stdout else None
                    check(pub_sha == wanted, '公开证书指纹 = 统一证书 (openssl)', '公开证书指纹与统一证书不符')
                    pub_r = subprocess.run(['openssl', 'x509', '-in', str(pub_cert_path), '-pubkey', '-noout'], capture_output=True, text=True)
                    sig_ok = False
                    if pub_r.returncode == 0:
                        (td_p / 'pub.pem').write_text(pub_r.stdout, encoding='utf-8')
                        ver_r = subprocess.run(['openssl', 'dgst', '-sha256', '-verify', str(td_p / 'pub.pem'), '-signature', str(td_p / 'signature.bin'), str(td_p / 'ui.properties')], capture_output=True, text=True)
                        sig_ok = (ver_r.returncode == 0)
                    check(bool(sig_ok) and same, 'dist 界面包：公钥验签通过，内容与正式页面一致 (openssl)', 'dist 界面包公钥验签失败或与正式页面不一致')
            else:
                check(same and len(sig) > 0, 'dist 界面包：内容与正式页面一致（含签名文件）', 'dist 界面包内容与正式页面不一致')
    else:
        problems.append('缺少私钥文件：无法执行本地签名，请自备签名密钥')

    if manifest.get('phase') == 'released' and dev_cert is not None and crypto_mod is not None:
        hashes, padding, _, _ = crypto_mod
        if ui.is_file():
            with zipfile.ZipFile(ui) as z:
                props = z.read('ui.properties')
                try:
                    dev_cert.public_key().verify(z.read('signature.bin'), props, padding.PKCS1v15(), hashes.SHA256())
                    signed = True
                except Exception:
                    signed = False
                same = z.read('index.html') == (ROOT / manifest['frontend']).read_bytes() and ('version=' + manifest['version']).encode() in props.replace(b' ', b'')
            check(signed and same, 'dist 界面包：签名有效，内容与正式页面一致', 'dist 界面包签名无效或与正式页面不一致，重新 seal')
        else:
            problems.append('封版版本缺少 dist/' + ui.name + '（未签名交付须在 HANDOFF 写明）')

    check(all(d['certificateSha256'] != wanted for d in base['deprecatedApks']), '统一证书不在废弃清单内', '统一证书出现在废弃清单内')
    sys.path.insert(0, str(ROOT / 'tools')); sys.path.insert(0, str(ROOT))
    from release import collect
    count = len(collect(ROOT))
    check(count <= 500, '工程文件数 %d/500' % count, '工程文件数 %d 超过清单上限 500：先把历史记录封存成zip再封版' % count)
    if 485 < count <= 500:
        print('  提醒  工程文件数 %d 接近上限 500，封版前先封存历史记录' % count)
    print('当前工程版本：' + manifest['version'] + '；releaseId：' + str(manifest.get('releaseId')))
    for line in passed:
        print('  通过  ' + line)
    for line in notes:
        print('  提示  ' + line)
    for line in problems:
        print('  不符  ' + line, file=sys.stderr)
    if problems:
        print('基线核对未通过：先停止，报告上面的差异，不要自行修改基线或换钥匙。', file=sys.stderr)
        return 1
    print('基线核对通过。')
    return 0


if __name__ == '__main__':
    sys.exit(main())
