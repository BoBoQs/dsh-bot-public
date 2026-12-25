#!/usr/bin/env python3
"""Preserve V128.1 optical source; assemble a worker-only lifecycle variant."""
from pathlib import Path
import hashlib

ROOT=Path(__file__).resolve().parent.parent
source=ROOT/'source/materials/prism-v128.1-reference.js'
text=source.read_text()
assert hashlib.sha256(source.read_bytes()).hexdigest() == '374e70e9b899c146f3fe6cde132354ee7507459c85b85020004be26fc2c209ac', 'Reference hash must be grounded before assembly'
text=text.replace("  this.canvas.addEventListener('webglcontextlost'", "  if(!this.tileMode)this.canvas.addEventListener('webglcontextlost'",1)
factory=(ROOT/'source/materials/prism-v128-tile-factory.js').read_text()
anchor='root.PrismLiquid={mount:'
assert text.count(anchor)==1
text=text.replace(anchor,factory+'\nroot.PrismLiquid={createTile,mount:',1)
assert text.count('})(window);')==1
text=text.replace('})(window);','})(globalThis);',1)
text+='\n'+(ROOT/'source/materials/prism-v128-tile-runtime.js').read_text()
cache=ROOT/'source/materials/prism-v128-baked.json'
if cache.exists(): text='globalThis.__DSH_V128_BAKED__='+cache.read_text()+';\n'+text
(ROOT/'source/materials/prism-v128-worker.js').write_text(text)
print('Assembled V128.1 worker; optical source retained')
