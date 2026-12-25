#!/usr/bin/env python3
"""Write a source zip for public release: devkey/ removed, signing.json no longer claims private material."""
import argparse
import json
from pathlib import Path
import zipfile

ROOT = Path(__file__).resolve().parent.parent


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', required=True, type=Path)
    args = parser.parse_args()
    manifest = json.loads((ROOT / 'manifest.json').read_text(encoding='utf-8'))
    args.out.mkdir(parents=True, exist_ok=True)
    target = args.out / ('DSH_v' + manifest['version'] + '_public_source.zip')
    names = sorted((set(manifest['files']) | {'manifest.json'}) - {n for n in manifest['files'] if n.startswith('devkey/')})
    with zipfile.ZipFile(target, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for name in names:
            data = (ROOT / name).read_bytes()
            if name == 'source/android/signing.json':
                identity = json.loads(data)
                identity.update({'privateMaterialIncluded': False, 'keyKind': 'public-no-key'}); identity.pop('privateMaterialPath', None)
                data = (json.dumps(identity, indent=2, ensure_ascii=False) + '\n').encode('utf-8')
            archive.writestr(zipfile.ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0)), data)
    print('已生成（不含 devkey）：' + str(target))
    print('提醒：公开版发布者应自备新钥匙并重编译 APK；新证书意味着用户须卸载重装。本包不保证通过 release verify。')


if __name__ == '__main__':
    main()
