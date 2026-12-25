"""Exercise the actual delivered ZIP through production UiUpdater on JVM stubs."""
from pathlib import Path
import argparse, json, subprocess, tempfile, zipfile
from ui_restore import STUBS

def main():
    parser=argparse.ArgumentParser(); parser.add_argument('bundle',type=Path); args=parser.parse_args()
    root=Path(__file__).resolve().parents[1]; bundle=args.bundle.resolve()
    manifest=json.loads((root/'manifest.json').read_text(encoding='utf-8')); version=manifest['version']; html=root/manifest['frontend']
    with tempfile.TemporaryDirectory(prefix='dsh-ui-release-') as directory:
        q=Path(directory)
        for name,text in STUBS.items():
            p=q/name; p.parent.mkdir(parents=True,exist_ok=True); p.write_text(text)
        bad=q/'bad-ui.zip'
        with zipfile.ZipFile(bundle) as src,zipfile.ZipFile(bad,'w') as out:
            for name in src.namelist():
                data=src.read(name)
                if name=='index.html': data+=b'changed'
                out.writestr(name,data)
        classes=q/'classes'; classes.mkdir(); state=q/'state'; state.mkdir()
        sources=list(q.rglob('*.java'))+[root/'source/android/java/io/dsh/customui/UiUpdater.java',root/'source/android/java/io/dsh/customui/UiBundle.java',root/'tests/UiReleaseImportCheck.java']
        subprocess.run(['java','-m','jdk.compiler/com.sun.tools.javac.Main','--release','8','-d',str(classes),*map(str,sources)],check=True)
        subprocess.run(['java','-cp',str(classes),'io.dsh.customui.UiReleaseImportCheck',str(state),str(root/'tests/fixtures/dsh-release-cert.pem'),str(bundle),str(html),str(bad),version],check=True)

if __name__=='__main__': main()
