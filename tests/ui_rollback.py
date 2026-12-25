#!/usr/bin/env python3
"""Compile production importer/parser against Android boundary stubs; use real old signed bundles."""
from pathlib import Path
import json,subprocess,tempfile,zipfile
from ui_restore import STUBS,run
ROOT=Path(__file__).resolve().parent.parent
fixtures=ROOT/'tests/fixtures'
with tempfile.TemporaryDirectory(prefix='dsh-ui-rollback-') as directory:
    t=Path(directory)
    for relative,code in STUBS.items():
        p=t/relative;p.parent.mkdir(parents=True,exist_ok=True);p.write_text(code)
    run(['openssl','req','-x509','-newkey','rsa:2048','-keyout',t/'throwaway-key.pem','-out',t/'other-cert.pem','-nodes','-subj','/CN=DSH disposable wrong signer','-days','1','-sha256'])
    with zipfile.ZipFile(fixtures/'DSH_UI_v17.4.87.zip') as source,zipfile.ZipFile(t/'tampered.zip','w',zipfile.ZIP_DEFLATED) as target:
        for n in source.namelist():target.writestr(n,source.read(n)+(b'changed' if n=='index.html' else b''))
    classes=t/'classes';classes.mkdir()
    sources=list(t.rglob('*.java'))+[ROOT/'source/android/java/io/dsh/customui'/n for n in ('UiUpdater.java','UiBundle.java')]+[ROOT/'tests/UiRollbackCheck.java']
    run(['java','-m','jdk.compiler/com.sun.tools.javac.Main','--release','8','-d',classes,*sources])
    result=run(['java','-cp',classes,'io.dsh.customui.UiRollbackCheck',t,fixtures/'dsh-release-cert.pem',fixtures/'DSH_UI_v17.4.87.zip',fixtures/'DSH_UI_v17.4.95.zip',t/'other-cert.pem',t/'tampered.zip',fixtures/'DSH_UI_v17.4.71.zip'])
    print(result.stdout.strip())
    report=json.loads(result.stdout);report.update(version=json.loads((ROOT/'manifest.json').read_text())['version'],androidBoundaryStubs=True,atomicFileIsStub=True)
    (ROOT/'docs/ui-rollback97-checks.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
