#!/usr/bin/env python3
"""Build-time contracts for the one formal page; never add a UI runtime owner.

Top-level named functions use column 0 or four spaces. This convention check
is followed by Node's real syntax checker; it is not a JavaScript parser.
"""
import argparse
from collections import Counter
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import subprocess
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]


class Scripts(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.items = []
        self.active = None

    def handle_starttag(self, tag, attrs):
        if tag == 'script':
            attrs = dict(attrs)
            if 'src' in attrs:
                raise ValueError('Formal UI must remain self-contained')
            self.active = {'id': attrs.get('id'), 'code': ''}
            self.items.append(self.active)

    def handle_data(self, value):
        if self.active is not None:
            self.active['code'] += value

    def handle_endtag(self, tag):
        if tag == 'script':
            self.active = None


def check(root=ROOT):
    root = Path(root)
    release = json.loads((root / 'manifest.json').read_text())
    html = (root / release['frontend']).read_text()
    parser = Scripts()
    parser.feed(html)
    # 17.4.209 起液态玻璃模块随 209 基线退役，正式页只保留运动策略 + 两段内联脚本
    if [s['id'] for s in parser.items] != ['dsh-motion-policy', None, None]:
        raise ValueError('Unexpected script order/module; audit the module map first')
    names = []
    for script in parser.items:
        code = script['code']
        names.extend(re.findall(r'^(?:    )?(?:async )?function\s+(\w+)\s*\(', code, re.M))
        result = subprocess.run(['node', '--check'], input=code, text=True, capture_output=True)
        if result.returncode:
            raise ValueError(result.stderr.strip())
    duplicates = sorted(n for n, count in Counter(names).items() if count > 1)
    if duplicates:
        raise ValueError('Duplicate top-level owners: ' + ', '.join(duplicates))
    if re.search(r'\blegacyP\d\w*|\bP6_LEGACY_CLEANUP\b', html):
        raise ValueError('Retired liquid implementation reintroduced')
    if re.search(r'comp-AA02|session-fission-layer|session-liquid-layer|SpaceDropletMaterial|'
                 r'beginSessionStackPull|renderSessionPullProgress|releaseSessionStackPull|'
                 r'computeUnifiedFissionGeometry|dropletGestureMode|--aa02-source-', html):
        raise ValueError('UI120 retired top droplet/pull implementation reintroduced')
    for owner in ('openSpaceOverview', 'closeSpaceOverview', 'resetSpaceOverview',
                  'handleTopBarPointerDown', 'handleTopBarPointerMove', 'handleTopBarPointerUp',
                  'botOrbitPoint', 'botOrbitRoute', 'botOrbitRoutePosition', 'botOrbitPointer',
                  'botOrbitNavigationBottom', 'updateBotOrbitGeometry', 'projectTopDeck',
                  'preparePoolCylinder', 'projectPoolCylinder', 'stopTopDeckFrame',
                  'makeTopDeckTween', 'settleTopDeck', 'scheduleTopDeckPose', 'updateTopBotPosition'):
        if names.count(owner) != 1:
            raise ValueError('Missing or duplicate navigation owner: ' + owner)
    if not re.search(r'\bBOT_UPDATE_HOLD_MS\s*=\s*3000\b', html):
        raise ValueError('Bot update hold must remain 3000ms')
    embedded = {s['id']: s['code'].strip() for s in parser.items if s['id']}
    for name, file in [('dsh-motion-policy', 'source/motion/motion-policy.js')]:
        if embedded[name] != (root / file).read_text().strip():
            raise ValueError('Generated module drift: ' + file)
    import sync_motion
    previous = sync_motion.ROOT
    try:
        sync_motion.ROOT = root
        for file, content in sync_motion.render():
            if file.read_text() != content:
                raise ValueError('Motion policy out of sync: ' + str(file.relative_to(root)))
    finally:
        sync_motion.ROOT = previous
    config = json.loads((root / 'source/android/app.json').read_text())
    native = (root / 'source/android/java/io/dsh/customui/MainActivity.java').read_text()
    if re.search(r'APP_VERSION\s*=\s*"([^"]+)"', native)[1] != config['versionName']:
        raise ValueError('Native source/config version mismatch')
    manifest = ET.parse(root / 'source/android/AndroidManifest.xml').getroot()
    ns = '{http://schemas.android.com/apk/res/android}'
    sdk = manifest.find('uses-sdk')
    if (manifest.get('package') != config['applicationId']
            or manifest.get(ns + 'versionName') != config['versionName']
            or int(manifest.get(ns + 'versionCode')) != config['versionCode']
            or int(sdk.get(ns + 'minSdkVersion')) != config['minimumApi']
            or int(sdk.get(ns + 'targetSdkVersion')) != config['targetApi']):
        raise ValueError('Native manifest/config mismatch')
    return {'version': release['version'], 'scripts': len(parser.items),
            'topLevelFunctions': len(names), 'duplicateOwners': duplicates,
            'modulesSynchronized': True, 'nativeVersion': config['versionName']}


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('root', type=Path, nargs='?', default=ROOT)
    args = p.parse_args()
    try:
        print(json.dumps(check(args.root)))
    except (ValueError, AssertionError) as error:
        raise SystemExit(str(error))
