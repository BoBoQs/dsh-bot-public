package io.dsh.customui;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.net.Uri;
import android.util.AtomicFile;
import java.io.ByteArrayInputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.security.cert.CertificateFactory;
import java.util.Arrays;
import java.util.concurrent.TimeUnit;
import java.util.function.BooleanSupplier;

/** Production import/restore/parser with boundary-only Android stubs. */
public final class UiRollbackCheck {
    static int checks, reloads;
    static Path root, old87, new95;
    static byte[] cert, otherCert, bytes87, bytes95;
    static Activity activity;
    static UiUpdater updater;
    static void check(boolean ok, String label) {
        if (!ok) throw new AssertionError(label);
        checks++;
    }
    static void until(BooleanSupplier done) throws Exception {
        long end = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
        while (!done.getAsBoolean()) {
            Runnable r = activity.queue.poll(100, TimeUnit.MILLISECONDS);
            if (r != null) r.run();
            if (System.nanoTime() > end) throw new AssertionError("UI completion timeout");
        }
    }
    static void next() throws Exception {
        Runnable r = activity.queue.poll(5, TimeUnit.SECONDS);
        if (r == null) throw new AssertionError("Missing UI callback");
        r.run();
    }
    static Path file() { return activity.dir.toPath().resolve("dsh-selected-ui.zip"); }
    static void fresh(String name, byte[] selected, byte[] certificate) throws Exception {
        Path dir = Files.createDirectory(root.resolve(name));
        if (selected != null) Files.write(dir.resolve("dsh-selected-ui.zip"), selected);
        activity = new Activity(dir.toFile(), certificate, 1704097);
        reloads = 0; updater = new UiUpdater(activity, () -> reloads++);
        AtomicFile.reset(); AtomicFile.release.countDown();
        final boolean[] ready = {false}; updater.restore(() -> ready[0] = true);
        until(() -> ready[0]); updater.onResume();
    }
    static void select(Path source) {
        updater.begin();
        check(activity.picked == 53 && updater.isBusy(), "original picker/busy owner");
        updater.result(53, Activity.RESULT_OK, new Intent("result").setData(new Uri(source.toString())));
    }
    static void expectKept95(String label) throws Exception {
        check("17.4.95".equals(updater.version()) && Arrays.equals(bytes95, Files.readAllBytes(file())), label);
    }
    public static void main(String[] args) throws Exception {
        root = Paths.get(args[0]); cert = Files.readAllBytes(Paths.get(args[1]));
        old87 = Paths.get(args[2]); new95 = Paths.get(args[3]); otherCert = Files.readAllBytes(Paths.get(args[4]));
        bytes87 = Files.readAllBytes(old87); bytes95 = Files.readAllBytes(new95);
        java.security.PublicKey key = CertificateFactory.getInstance("X.509")
            .generateCertificate(new ByteArrayInputStream(cert)).getPublicKey();
        UiBundle bundle87 = UiBundle.read(new ByteArrayInputStream(bytes87), key);
        check(bundle87.compatibilityError("io.dsh.customui",1704097)==null, "real 87 compatible with 97 shell");
        check(bundle87.error("io.dsh.customui",1704097,1704095)!=null, "strict upgrade API retains version gate");
        check(bundle87.compatibilityError("another.app",1704097)!=null, "rollback still enforces app ID");
        check(bundle87.compatibilityError("io.dsh.customui",1704071)!=null, "rollback still enforces minimum APK");

        // An APK restore must show its bundled page even with a previously
        // selected dark UI. A later deliberate import must still survive restart.
        Path legacyDir = Files.createDirectory(root.resolve("blueRestoreInstall"));
        Path legacyFile = legacyDir.resolve("dsh-current-ui.zip");
        Files.write(legacyFile, bytes95);
        activity = new Activity(legacyDir.toFile(), cert, 1704097);
        updater = new UiUpdater(activity, () -> reloads++);
        AtomicFile.reset(); AtomicFile.release.countDown();
        final boolean[] blueReady = {false}; updater.restore(() -> blueReady[0] = true);
        until(() -> blueReady[0]); updater.onResume();
        check(updater.version() == null, "restoring APK uses bundled blue page despite old selected dark UI");
        try (java.io.InputStream in = updater.page()) { check("bundled".equals(new String(read(in), "UTF-8")), "restoring APK routes page to bundled asset"); }
        check(Arrays.equals(bytes95, Files.readAllBytes(legacyFile)), "prior selected archive remains byte-identical and recoverable");
        Path blue71 = Paths.get(args[6]); byte[] bytes71 = Files.readAllBytes(blue71);
        UiBundle bundle71 = UiBundle.read(new ByteArrayInputStream(bytes71), key);
        check(bundle71.compatibilityError("io.dsh.customui", 1704097) == null, "original blue UI is compatible and authentic");
        select(blue71); next(); AlertDialog.shown.accept(); until(() -> !updater.isBusy());
        check("17.4.71".equals(updater.version()) && Arrays.equals(bytes71, Files.readAllBytes(file())), "deliberate blue import is stored without renumbering");
        updater.onDestroy(); activity = new Activity(legacyDir.toFile(), cert, 1704097);
        updater = new UiUpdater(activity, () -> reloads++);
        AtomicFile.reset(); AtomicFile.release.countDown();
        final boolean[] blueRestarted = {false}; updater.restore(() -> blueRestarted[0] = true);
        until(() -> blueRestarted[0]); updater.onResume();
        check("17.4.71".equals(updater.version()), "new deliberate UI selection survives restart on restoring APK");
        try (java.io.InputStream in = updater.page()) { check(Arrays.equals(bundle71.html, read(in)), "restarted blue page is the exact original HTML"); }
        check(Arrays.equals(bytes95, Files.readAllBytes(legacyFile)), "new import and restart do not alter old UI archive");

        fresh("cancel",bytes95,cert); expectKept95("97 host preserves signed 95 on startup");
        select(old87); next();
        check(AlertDialog.shown.visible && AlertDialog.shown.message.contains("17.4.95") && AlertDialog.shown.message.contains("17.4.87"), "downgrade names actual versions");
        check(AtomicFile.writes==0 && reloads==0,"no activation before approval");
        AlertDialog.shown.reject(); expectKept95("cancel keeps original signed bytes");
        check(!updater.isBusy() && reloads==0,"cancel releases operation");
        select(old87); next(); AlertDialog.shown.cancel(); expectKept95("Back/cancel keeps original bytes");

        select(old87); next(); AlertDialog.shown.accept(); until(() -> !updater.isBusy());
        check("17.4.87".equals(updater.version()) && Arrays.equals(bytes87,Files.readAllBytes(file())),"confirmed downgrade stores ORIGINAL 87 without renumbering");
        try (java.io.InputStream in=updater.page()) { check(Arrays.equals(bundle87.html,read(in)),"active page equals original 87 HTML"); }
        check(reloads==1,"exactly one reload after atomic commit");
        updater.onDestroy(); activity=new Activity(activity.dir,cert,1704097); updater=new UiUpdater(activity,()->reloads++);
        AtomicFile.reset(); AtomicFile.release.countDown(); final boolean[] ready={false};updater.restore(()->ready[0]=true);until(()->ready[0]);updater.onResume();
        check("17.4.87".equals(updater.version())&&Arrays.equals(bytes87,Files.readAllBytes(file())),"87 survives restart below native 97 version");
        int dialogs=AlertDialog.created;select(new95);until(()->!updater.isBusy());
        expectKept95("subsequent 87 to 95 upgrade succeeds");check(AlertDialog.created==dialogs,"upgrade has no rollback confirmation");
        select(new95);until(()->!updater.isBusy());check(activity.messages.get(activity.messages.size()-1).contains("无需重复"),"repeat import remains rejected");

        fresh("paused",bytes95,cert);select(old87);updater.onPause();dialogs=AlertDialog.created;next();
        check(AlertDialog.created==dialogs&&AtomicFile.writes==0&&updater.isBusy(),"prepare while paused cannot show/activate");
        updater.onResume();check(AlertDialog.shown.visible,"resume presents pending rollback");
        AlertDialog.shown.accept();updater.onPause();until(()->!updater.isBusy());
        check(reloads==0,"background commit defers page reload");updater.onResume();check(reloads==1,"resume reloads approved page once");

        fresh("destroy",bytes95,cert);select(old87);next();AlertDialog stale=AlertDialog.shown;updater.onDestroy();stale.accept();
        expectKept95("destroyed confirmation cannot activate stale candidate");check(!stale.visible&&AtomicFile.writes==0,"destroy dismisses native dialog");

        fresh("writeFailure",bytes95,cert);select(old87);next();AtomicFile.failNext=true;AlertDialog.shown.accept();until(()->!updater.isBusy());
        expectKept95("partial write failure restores prior signed bytes");check(AtomicFile.rollbacks==1&&reloads==0,"failed commit does not reload");

        fresh("tamper",bytes95,cert);dialogs=AlertDialog.created;select(Paths.get(args[5]));until(()->!updater.isBusy());
        expectKept95("tampered HTML cannot downgrade");check(AlertDialog.created==dialogs&&AtomicFile.writes==0,"tamper rejected before approval");
        fresh("wrongSigner",null,otherCert);dialogs=AlertDialog.created;select(old87);until(()->!updater.isBusy());
        check(updater.version()==null&&!Files.exists(file())&&AlertDialog.created==dialogs&&AtomicFile.writes==0,"foreign signature rejected before approval");
        System.out.println("{\"checks\":"+checks+",\"passed\":true,\"androidDevice\":false,\"original87And95\":true}");
    }
    static byte[] read(java.io.InputStream input)throws Exception {
        java.io.ByteArrayOutputStream out=new java.io.ByteArrayOutputStream();byte[] b=new byte[8192];int n;
        while((n=input.read(b))!=-1)out.write(b,0,n);return out.toByteArray();
    }
}
