package io.dsh.customui;
import android.app.Activity;
import android.util.AtomicFile;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.concurrent.TimeUnit;
public final class UiRestoreCheck {
 static int checks;
 static void check(boolean ok){if(!ok)throw new AssertionError("restore check "+(checks+1));checks++;}
 static byte[] cert,future,stale;static Path root;
 static UiUpdater restore(String name,byte[] bytes,boolean destroyBefore,boolean destroyQueued)throws Exception {
  Path dir=Files.createDirectory(root.resolve(name)),file=dir.resolve("dsh-selected-ui.zip");if(bytes!=null)Files.write(file,bytes);
  Activity activity=new Activity(dir.toFile(),cert);AtomicFile.reset();final int[] ready={0};UiUpdater updater=new UiUpdater(activity,()->{});
  if(name.equals("valid"))check(AtomicFile.reads==0);
  updater.restore(()->ready[0]++);
  if(!AtomicFile.entered.await(5,TimeUnit.SECONDS))throw new AssertionError("worker failed to enter");
  if(name.equals("valid"))check(activity.queue.isEmpty()&&updater.version()==null&&ready[0]==0);
  if(destroyBefore)updater.onDestroy();AtomicFile.release.countDown();
  Runnable commit=activity.queue.poll(5,TimeUnit.SECONDS);if(commit==null)throw new AssertionError("no completion");
  if(name.equals("valid"))check(AtomicFile.closed&&updater.version()==null);
  if(destroyQueued)updater.onDestroy();commit.run();
  if(name.equals("valid")){
   check("17.4.64".equals(updater.version()));check(ready[0]==1&&activity.queue.isEmpty());
   try(java.io.InputStream in=updater.page()){check(new String(read(in),"UTF-8").contains("authenticated test"));}
  }else if(name.equals("stale")){check(ready[0]==1&&"17.4.63".equals(updater.version())&&Files.exists(file));}
  else if(destroyBefore||destroyQueued){check(ready[0]==0&&updater.version()==null&&Files.exists(file));}
  else {check(ready[0]==1&&updater.version()==null&&!Files.exists(file));try(java.io.InputStream in=updater.page()){check(new String(read(in),"UTF-8").equals("bundled"));}}
  return updater;
 }
 static byte[] read(java.io.InputStream in)throws Exception{java.io.ByteArrayOutputStream out=new java.io.ByteArrayOutputStream();byte[] b=new byte[256];int n;while((n=in.read(b))!=-1)out.write(b,0,n);return out.toByteArray();}
 public static void main(String[] args)throws Exception {
  root=Paths.get(args[0]);cert=Files.readAllBytes(Paths.get(args[1]));future=Files.readAllBytes(Paths.get(args[2]));stale=Files.readAllBytes(Paths.get(args[3]));
  restore("valid",future,false,false);restore("stale",stale,false,false);restore("corrupt",new byte[]{1,2,3},false,false);
  restore("destroyWorker",future,true,false);restore("destroyQueued",future,false,true);
  System.out.println("{\"checks\":"+checks+",\"passed\":true,\"coverage\":\"production authenticated restore, blocked worker, deferred commit and lifecycle cancellation\"}");
 }
}
