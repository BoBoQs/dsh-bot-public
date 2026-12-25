#!/usr/bin/env python3
"""Generate HTML/runtime defaults from the APK's single MotionPolicy definition."""
import argparse
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent.parent


def render():
    native = (ROOT/'source/android/java/io/dsh/customui/MotionPolicy.java').read_text()
    def value(name):
        raw = re.search(r'\b'+name+r'\s*=\s*([^;]+);',native)[1].strip()
        return float(raw) if '.' in raw else int(raw)
    curve = [float(n) for n in re.search(r'\bCURVE\s*=\s*"([^"]+)"',native)[1].split(',')]
    profile = dict(protocol=value('PROTOCOL'),revision=value('REVISION'),largeMs=value('LARGE_MS'),
                   smallMs=value('SMALL_MS'),curve=curve,fadeOutScale=value('FADE_OUT_SCALE'),fadeOutCapMs=value('FADE_OUT_CAP_MS'))
    runtime_path = ROOT/'source/motion/motion-policy.js'
    runtime = re.sub(r'/\* MOTION_DEFAULT_BEGIN \*/.*?/\* MOTION_DEFAULT_END \*/',
        '/* MOTION_DEFAULT_BEGIN */ '+json.dumps(profile,separators=(',',':'))+' /* MOTION_DEFAULT_END */',runtime_path.read_text(),flags=re.S)
    html_path = ROOT/json.loads((ROOT/'manifest.json').read_text())['frontend']
    html = html_path.read_text()
    script = '<script id="dsh-motion-policy">\n'+runtime.rstrip()+'\n  </script>'
    if 'id="dsh-motion-policy"' in html:
        html,n = re.subn(r'<script id="dsh-motion-policy">.*?</script>',lambda _:script,html,count=1,flags=re.S)
        assert n == 1
    else:
        assert html.count('  <style>') == 1
        html = html.replace('  <style>','  '+script+'\n  <style>',1)
    tokens = '\n'.join(['      /* MOTION_TOKENS_BEGIN: generated from native MotionPolicy */',
        f'      --dsh-motion-large: {profile["largeMs"]}ms;',f'      --dsh-motion-small: {profile["smallMs"]}ms;',
        '      --dsh-motion-curve: cubic-bezier('+','.join(format(n,'g') for n in curve)+');',
        '      /* MOTION_TOKENS_END */'])
    if '/* MOTION_TOKENS_BEGIN' in html:
        html,n = re.subn(r'      /\* MOTION_TOKENS_BEGIN.*?/\* MOTION_TOKENS_END \*/',lambda _:tokens,html,count=1,flags=re.S)
        assert n == 1
    else:
        html = html.replace('    :root {','    :root {\n'+tokens,1)
    for key,val in [('scale',profile['fadeOutScale']),('cap-ms',profile['fadeOutCapMs'])]:
        html,n = re.subn(r'(--ui-fade-out-'+key+r':\s*)[^;]+;',lambda m:m[1]+format(val,'g')+';',html,count=1)
        assert n == 1
    return [(runtime_path,runtime),(html_path,html)]


if __name__ == '__main__':
    parser = argparse.ArgumentParser(); parser.add_argument('--check',action='store_true'); args=parser.parse_args()
    outputs = render()
    changed = [(path, content) for path, content in outputs if path.read_text() != content]
    if changed and not args.check and json.loads((ROOT/'manifest.json').read_text())['phase'] != 'working':
        parser.error('Begin a new release before changing frozen motion defaults')
    for path, content in changed:
        if args.check:
            raise SystemExit('Motion policy out of sync: ' + str(path.relative_to(ROOT)))
        path.write_text(content)
    print('Native motion policy and embedded UI defaults are synchronized')
