"""Check this release's RSA APK v2/v3 signatures and protected content digest.

This is a narrow verifier for the delivered APK, not an Android installer.
"""
import hashlib, json, struct, sys, zipfile
from pathlib import Path
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding

def u32(b, p=0): return struct.unpack_from('<I', b, p)[0]
def u64(b, p=0): return struct.unpack_from('<Q', b, p)[0]
def lp(b, p=0):
    n = u32(b, p); end = p + 4 + n
    assert end <= len(b)
    return b[p+4:end], end
def seq(b):
    p = 0
    while p < len(b):
        value, p = lp(b, p)
        yield value
    assert p == len(b)

def verify(raw, expected):
    eocd = raw.rfind(b'PK\x05\x06')
    assert eocd >= 0 and eocd + 22 + struct.unpack_from('<H', raw, eocd+20)[0] == len(raw)
    cd = u32(raw, eocd+16)
    assert raw[cd-16:cd] == b'APK Sig Block 42'
    start = cd - u64(raw, cd-24) - 8
    assert u64(raw, start) == u64(raw, cd-24)
    blocks = {}; p = start+8
    while p < cd-24:
        length = u64(raw, p); p += 8
        block_id = u32(raw, p)
        assert block_id not in blocks
        blocks[block_id] = raw[p+4:p+length]; p += length
    assert p == cd-24
    end = bytearray(raw[eocd:]); struct.pack_into('<I', end, 16, start)
    chunks = []
    for section in [raw[:start], raw[cd:eocd], end]:
        for p in range(0, len(section), 1024*1024):
            c = section[p:p+1024*1024]
            chunks.append(hashlib.sha256(b'\xa5'+struct.pack('<I',len(c))+c).digest())
    content = hashlib.sha256(b'\x5a'+struct.pack('<I',len(chunks))+b''.join(chunks)).digest()
    results = []
    for block_id, name in [(0x7109871a, 'v2'), (0xf05368c0, 'v3')]:
        signer_list, count = lp(blocks[block_id]); assert count == len(blocks[block_id])
        signers = list(seq(signer_list)); assert len(signers) == 1
        signer = signers[0]; signed, p = lp(signer)
        if name == 'v3':
            minimum, maximum = u32(signer,p), u32(signer,p+4); p += 8
        signatures, p = lp(signer,p); public, p = lp(signer,p); assert p == len(signer)
        digests, q = lp(signed); certs, q = lp(signed,q)
        if name == 'v3':
            assert (minimum, maximum) == (u32(signed,q),u32(signed,q+4)); q += 8
        attrs, q = lp(signed,q)
        # V2's signed payload may carry zero padding after attributes; the
        # complete signed byte sequence is verified below, including padding.
        assert q == len(signed) or (name == 'v2' and not any(signed[q:]))
        cert = x509.load_der_x509_certificate(next(seq(certs)))
        assert cert.fingerprint(hashes.SHA256()).hex() == expected
        key = cert.public_key()
        assert key.public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo) == public
        digest_map = {}
        for record in seq(digests):
            value, r = lp(record,4); assert r == len(record); digest_map[u32(record)] = value
        signature_ids = []
        for record in seq(signatures):
            alg = u32(record); signature, r = lp(record,4); assert r == len(record)
            assert alg in (0x0101,0x0103), 'Unexpected algorithm; do not claim verification'
            scheme = padding.PSS(mgf=padding.MGF1(hashes.SHA256()),salt_length=32) if alg == 0x0101 else padding.PKCS1v15()
            key.verify(signature,signed,scheme,hashes.SHA256())
            assert digest_map[alg] == content, 'APK protected content digest mismatch'
            signature_ids.append(alg)
        assert signature_ids and set(signature_ids) == set(digest_map)
        results.append(name)
    return results

if __name__ == '__main__':
    root = Path(__file__).resolve().parents[1]
    apk = root/'dist/DSH_UI_v17.4.300.apk'
    raw = apk.read_bytes(); expected = json.loads((root/'source/android/signing.json').read_text())['certificateSha256']
    schemes = verify(raw,expected)
    damaged = bytearray(raw); damaged[50] ^= 1
    try: verify(bytes(damaged),expected)
    except AssertionError: pass
    else: raise AssertionError('Tampered protected bytes accepted')
    with zipfile.ZipFile(apk) as z:
        assert z.testzip() is None
        metadata = json.loads(z.read('assets/ui.json'))
        assert hashlib.sha256(z.read('assets/index.html')).hexdigest() == metadata['sha256']
        assert metadata['version'] == '17.4.300'
    print(json.dumps({'apk':apk.name,'sha256':hashlib.sha256(raw).hexdigest(),'certificateSha256':expected,
      'signatureSchemesVerified':schemes,'tamperedContentRejected':True,'embeddedUiVersion':'17.4.300','androidDevice':False}))
