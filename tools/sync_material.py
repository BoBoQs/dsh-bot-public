#!/usr/bin/env python3
"""Historical PRISM72–95 entry; never attach it to the restored UI97+ page."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if __name__ == '__main__':
    release = json.loads((ROOT / 'manifest.json').read_text())
    raise SystemExit('PRISM72–95 synchronization is archived. Current UI ' + release['version']
                     + ' usas original liquid surfaces; glass module retired in 17.4.209. '
                     + 'Use tools/sync_f01_glass.py; historical optical references remain unchanged.')
