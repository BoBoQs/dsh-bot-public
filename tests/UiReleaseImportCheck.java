package io.dsh.customui;
import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.util.AtomicFile;
import java.nio.file.*;
import java.util.Arrays;
import java.util.concurrent.TimeUnit;
import java.util.function.BooleanSupplier;

/** Actual release import/restore on production code, with Android boundary stubs. */
public final class UiReleaseImportCheck {
    static Activity activity; static UiUpdater updater; static int checks, reloads;
    static void check(boolean ok) { if (!ok) throw new AssertionError("check " + checks); checks++; }
    static void until(BooleanSupplier done) throws Exception {
        long end=System.nanoTime()+TimeUnit.SECONDS.toNanos(5);
        while(!done.getAsBoolean()) { Runnable r=activity.queue.poll(100,TimeUnit.MILLISECONDS); if(r!=null)r.run();
            if(System.nanoTime()>end)throw new AssertionError("timeout"); }
    }
    static void restore() throws Exception {
        AtomicFile.reset(); AtomicFile.release.countDown(); boolean[] ready={false};
        updater.restore(()->ready[0]=true); until(()->ready[0]); updater.onResume();
    }
    static void select(String path) throws Exception {
        updater.begin(); check(activity.picked==53 && updater.isBusy());
        updater.result(53,Activity.RESULT_OK,new Intent("result").setData(new Uri(path))); until(()->!updater.isBusy());
    }
    public static void main(String[] args) throws Exception {
        Path dir=Paths.get(args[0]), html=Paths.get(args[3]); String expected=args[5]; byte[] cert=Files.readAllBytes(Paths.get(args[1]));
        byte[] zip=Files.readAllBytes(Paths.get(args[2]));
        activity=new Activity(dir.toFile(),cert,1704124); updater=new UiUpdater(activity,()->reloads++); restore();
        check(updater.version()==null); select(args[2]);
        check(expected.equals(updater.version())); check(reloads==1);
        check(Arrays.equals(zip,Files.readAllBytes(dir.resolve("dsh-selected-ui.zip"))));
        check(Arrays.equals(Files.readAllBytes(html),read(updater.page())));
        select(args[2]); check(reloads==1); check(activity.messages.get(activity.messages.size()-1).contains("无需重复"));
        updater.onDestroy(); activity=new Activity(dir.toFile(),cert,1704124); updater=new UiUpdater(activity,()->reloads++); restore();
        check(expected.equals(updater.version())); check(Arrays.equals(Files.readAllBytes(html),read(updater.page())));
        select(args[4]); check(expected.equals(updater.version()));
        check(Arrays.equals(zip,Files.readAllBytes(dir.resolve("dsh-selected-ui.zip"))));
        System.out.println("{\"checks\":"+checks+",\"passed\":true,\"importVersion\":\""+expected+"\",\"installedApkCode\":1704124,\"restartPreserved\":true,\"corruptPackageRejected\":true,\"androidDevice\":false,\"atomicFileIsStub\":true}");
    }
    static byte[] read(java.io.InputStream in) throws Exception {
        try(java.io.InputStream source=in; java.io.ByteArrayOutputStream out=new java.io.ByteArrayOutputStream()) {
            byte[] b=new byte[8192]; int n; while((n=source.read(b))!=-1)out.write(b,0,n); return out.toByteArray();
        }
    }
}
