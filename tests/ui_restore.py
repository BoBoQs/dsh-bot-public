#!/usr/bin/env python3
"""Production restore/parser on JVM with Android stubs; not Android AtomicFile QA."""
from pathlib import Path
import hashlib,json,subprocess,tempfile,zipfile
ROOT=Path(__file__).resolve().parent.parent
STUBS={
 'android/app/Activity.java':r"""package android.app;
public class Activity {
 public static final int RESULT_OK=-1;public final java.io.File dir;public final byte[] cert;public final long apkCode;
 public final java.util.concurrent.LinkedBlockingQueue<Runnable> queue=new java.util.concurrent.LinkedBlockingQueue<>();
 public final java.util.List<String> messages=new java.util.ArrayList<>();public int picked;public boolean finishing;
 public Activity(java.io.File d,byte[] c){this(d,c,1704063);}public Activity(java.io.File d,byte[] c,long v){dir=d;cert=c;apkCode=v;}
 public java.io.File getFilesDir(){return dir;}public String getPackageName(){return "io.dsh.customui";}
 public android.content.pm.PackageManager getPackageManager(){return new android.content.pm.PackageManager(cert,apkCode);}
 public android.content.res.AssetManager getAssets(){return new android.content.res.AssetManager();}
 public android.content.ContentResolver getContentResolver(){return new android.content.ContentResolver();}
 public boolean isFinishing(){return finishing;}public void startActivityForResult(android.content.Intent i,int r){picked=r;}
 public void runOnUiThread(Runnable r){queue.add(r);}
}""",
 'android/content/DialogInterface.java':r"""package android.content;public interface DialogInterface {
 interface OnClickListener {void onClick(DialogInterface d,int which);}interface OnCancelListener{void onCancel(DialogInterface d);}
}""",
 'android/app/AlertDialog.java':r"""package android.app;public class AlertDialog implements android.content.DialogInterface {
 public static AlertDialog shown;public static int created;public boolean visible;
 public String title,message;public android.content.DialogInterface.OnClickListener positive,negative;public android.content.DialogInterface.OnCancelListener cancel;
 public void setOnCancelListener(android.content.DialogInterface.OnCancelListener c){cancel=c;}
 public void show(){shown=this;visible=true;created++;}public void dismiss(){visible=false;}
 public void accept(){visible=false;positive.onClick(this,1);}public void reject(){visible=false;negative.onClick(this,-1);}public void cancel(){visible=false;if(cancel!=null)cancel.onCancel(this);}
 public static class Builder {final AlertDialog d=new AlertDialog();public Builder(Activity a){}
 public Builder setTitle(String s){d.title=s;return this;}public Builder setMessage(String s){d.message=s;return this;}
 public Builder setNegativeButton(String s,android.content.DialogInterface.OnClickListener c){d.negative=c;return this;}
 public Builder setPositiveButton(String s,android.content.DialogInterface.OnClickListener c){d.positive=c;return this;}
 public AlertDialog create(){return d;}}
}""",
 'android/content/Intent.java':r"""package android.content;public class Intent {
 public static final String ACTION_OPEN_DOCUMENT="open",CATEGORY_OPENABLE="openable",EXTRA_LOCAL_ONLY="local";private android.net.Uri data;
 public Intent(String s){}public void addCategory(String s){}public void setType(String s){}public void putExtra(String s,boolean v){}
 public android.net.Uri getData(){return data;}public Intent setData(android.net.Uri u){data=u;return this;}
}""",
 'android/net/Uri.java':r'package android.net;public class Uri {public final String path;public Uri(String p){path=p;}public String getScheme(){return "content";}}',
 'android/content/ContentResolver.java':r'package android.content;public class ContentResolver {public java.io.InputStream openInputStream(android.net.Uri u)throws java.io.IOException{return new java.io.FileInputStream(u.path);}}',
 'android/content/res/AssetManager.java':r'package android.content.res;public class AssetManager {public java.io.InputStream open(String s){return new java.io.ByteArrayInputStream("bundled".getBytes());}}',
 'android/content/pm/PackageManager.java':r"""package android.content.pm;public class PackageManager {
 public static final int GET_SIGNING_CERTIFICATES=1;final byte[] cert;final long code;public PackageManager(byte[] c,long v){cert=c;code=v;}public PackageInfo getPackageInfo(String n,int f){return new PackageInfo(cert,code);}
}""",
 'android/content/pm/PackageInfo.java':r"""package android.content.pm;public class PackageInfo {
 public final SigningInfo signingInfo;final long code;public PackageInfo(byte[] c,long v){signingInfo=new SigningInfo(c);code=v;}public long getLongVersionCode(){return code;}
}""",
 'android/content/pm/SigningInfo.java':r'package android.content.pm;public class SigningInfo {final byte[] cert;public SigningInfo(byte[] c){cert=c;}public Signature[] getApkContentsSigners(){return new Signature[]{new Signature(cert)};}}',
 'android/content/pm/Signature.java':r'package android.content.pm;public class Signature {final byte[] cert;public Signature(byte[] c){cert=c;}public byte[] toByteArray(){return cert;}}',
 'android/widget/Toast.java':r'package android.widget;public class Toast {public static final int LENGTH_LONG=1;public static Toast makeText(android.app.Activity a,String s,int l){a.messages.add(s);return new Toast();}public void show(){}}',
 'android/util/AtomicFile.java':r"""package android.util;
public class AtomicFile {
 final java.io.File path,backup;public AtomicFile(java.io.File p){path=p;backup=new java.io.File(p+".bak");}
 public static volatile int reads,writes,rollbacks;public static volatile boolean closed,failNext;
 public static java.util.concurrent.CountDownLatch entered,release;
 public static void reset(){reads=writes=rollbacks=0;closed=failNext=false;entered=new java.util.concurrent.CountDownLatch(1);release=new java.util.concurrent.CountDownLatch(1);}
 public java.io.InputStream openRead()throws java.io.IOException {
  reads++;if(!Thread.currentThread().getName().equals("dsh-ui-restore"))throw new AssertionError("read must be on worker");entered.countDown();
  try{release.await();}catch(InterruptedException e){throw new java.io.IOException(e);}
  return new java.io.FileInputStream(path){public void close()throws java.io.IOException{super.close();closed=true;}};
 }
 public void delete(){path.delete();backup.delete();}
 public java.io.FileOutputStream startWrite()throws java.io.IOException {
  if(!Thread.currentThread().getName().equals("dsh-ui-activate"))throw new AssertionError("write must be on worker");writes++;
  if(path.exists())java.nio.file.Files.copy(path.toPath(),backup.toPath(),java.nio.file.StandardCopyOption.REPLACE_EXISTING);
  final boolean fail=failNext;failNext=false;
  return new java.io.FileOutputStream(path){public void write(byte[] bytes)throws java.io.IOException{if(fail){super.write(bytes,0,Math.min(16,bytes.length));throw new java.io.IOException("simulated storage failure");}super.write(bytes);}};
 }
 public void finishWrite(java.io.FileOutputStream f)throws java.io.IOException{f.close();backup.delete();}
 public void failWrite(java.io.FileOutputStream f)throws java.io.IOException{rollbacks++;f.close();if(backup.exists())java.nio.file.Files.move(backup.toPath(),path.toPath(),java.nio.file.StandardCopyOption.REPLACE_EXISTING);else path.delete();}
}"""
}

def run(args):
 result=subprocess.run(list(map(str,args)),stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
 if result.returncode: print(result.stderr[-4000:]);result.check_returncode()
 return result
def main():
 with tempfile.TemporaryDirectory(prefix='dsh-restore63-') as directory:
  t=Path(directory);key=t/'key.pem';cert=t/'cert.pem'
  run(['openssl','req','-x509','-newkey','rsa:2048','-keyout',key,'-out',cert,'-nodes','-subj','/CN=DSH disposable restore test','-days','1','-sha256'])
  html=b'<!doctype html><title>authenticated test</title><script>window.__DSH_NATIVE_IME__={protocol:1}</script>'
  for version,code in [('future',1704064),('stale',1704063)]:
   metadata=(f'format=dsh-ui-bundle-1\napplicationId=io.dsh.customui\nversion=17.4.{code%1000}\nversionCode={code}\nminimumApkVersionCode=1704063\nnativeImeProtocol=1\nuiUpdateProtocol=1\nbridgeProtocol=1\nbridgeDataSchema=1\nsha256={hashlib.sha256(html).hexdigest()}\n').encode()
   meta=t/'metadata';meta.write_bytes(metadata);signature=t/'signature'
   run(['openssl','dgst','-sha256','-sign',key,'-out',signature,meta])
   with zipfile.ZipFile(t/(version+'.zip'),'w',zipfile.ZIP_DEFLATED) as z:
    z.writestr('ui.properties',metadata);z.writestr('index.html',html);z.writestr('signature.bin',signature.read_bytes())
  for relative,code in STUBS.items():
   p=t/relative;p.parent.mkdir(parents=True,exist_ok=True);p.write_text(code)
  sources=list(t.rglob('*.java'))+[ROOT/'source/android/java/io/dsh/customui'/n for n in ['UiUpdater.java','UiBundle.java']]+[ROOT/'tests/UiRestoreCheck.java']
  classes=t/'classes';classes.mkdir();run(['java','-m','jdk.compiler/com.sun.tools.javac.Main','--release','8','-d',classes,*sources])
  result=run(['java','-cp',classes,'io.dsh.customui.UiRestoreCheck',t,cert,t/'future.zip',t/'stale.zip']);print(result.stdout.strip())
  report=json.loads(result.stdout);report.update(version=json.loads((ROOT/'manifest.json').read_text())['version'],androidDevice=False,atomicFileIsStub=True)
  (ROOT/'docs/ui-restore-checks.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')

if __name__ == '__main__': main()
