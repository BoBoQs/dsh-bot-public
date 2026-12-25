package io.dsh.customui;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.widget.Toast;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;

/** A user-selected APK update. No backend commands, downloader, or silent install. */
final class AppUpdater {
    private static final int PICK_UPDATE = 51, INSTALL_ACCESS = 52;
    private static final long MAX_BYTES = 32L * 1024 * 1024;
    private final Activity activity;
    private boolean busy, resumed, waitingAccess;
    private File pending;

    AppUpdater(Activity activity) {
        this.activity = activity;
        File[] leftovers = activity.getCacheDir().listFiles((dir, name) -> name.startsWith("dsh-update-") && name.endsWith(".apk"));
        if (leftovers != null) for (File file : leftovers) file.delete();
    }
    void onResume() { resumed = true; if (pending != null && !waitingAccess) advance(); }
    void onPause() { resumed = false; }
    void onDestroy() { if (pending != null) pending.delete(); pending = null; }
    boolean isBusy() { return busy; }

    void begin() {
        if (busy) { message("请先完成当前更新选择"); return; }
        if (!resumed || activity.isDestroyed()) return;
        busy = true;
        Intent choose = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        choose.addCategory(Intent.CATEGORY_OPENABLE);
        // Some download providers label APKs as octet-stream; validate real contents.
        choose.setType("*/*");
        choose.putExtra(Intent.EXTRA_LOCAL_ONLY, true);
        try { activity.startActivityForResult(choose, PICK_UPDATE); }
        catch (Exception e) { busy = false; message("无法打开文件选择器"); }
    }

    boolean result(int request, int result, Intent data) {
        if (request == PICK_UPDATE) {
            if (result != Activity.RESULT_OK || data == null || data.getData() == null) { busy = false; return true; }
            Uri source = data.getData();
            if (!"content".equals(source.getScheme())) { busy = false; message("请选择手机文件中的APK"); return true; }
            message("正在检查更新包");
            new Thread(() -> prepare(source), "dsh-update-read").start();
            return true;
        }
        if (request == INSTALL_ACCESS) {
            waitingAccess = false;
            if (!activity.getPackageManager().canRequestPackageInstalls()) {
                clear(); message("未允许安装；当前版本保持");
            } else if (resumed) advance();
            return true;
        }
        return false;
    }

    private void prepare(Uri source) {
        File copy = null;
        try {
            copy = File.createTempFile("dsh-update-", ".apk", activity.getCacheDir());
            try (InputStream input = activity.getContentResolver().openInputStream(source);
                 OutputStream output = new FileOutputStream(copy)) {
                if (input == null) throw new IllegalStateException("无法读取安装包");
                byte[] buffer = new byte[16384]; long bytes = 0; int count;
                while ((count = input.read(buffer)) != -1) {
                    bytes += count;
                    if (bytes > MAX_BYTES) throw new IllegalStateException("更新包超过32MB");
                    output.write(buffer, 0, count);
                }
                if (bytes == 0) throw new IllegalStateException("安装包为空");
            }
            PackageManager pm = activity.getPackageManager();
            PackageInfo selected = pm.getPackageArchiveInfo(copy.getAbsolutePath(), PackageManager.GET_SIGNING_CERTIFICATES);
            PackageInfo installed = pm.getPackageInfo(activity.getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES);
            if (selected == null) throw new IllegalStateException("文件不是可识别的APK");
            String error = UpdatePolicy.error(installed.packageName, installed.getLongVersionCode(), signers(installed),
                selected.packageName, selected.getLongVersionCode(), signers(selected));
            if (error != null) throw new IllegalStateException(error);
            File verified = copy;
            activity.runOnUiThread(() -> {
                if (activity.isDestroyed() || activity.isFinishing()) { verified.delete(); return; }
                pending = verified;
                message("更新至 " + selected.versionName);
                if (resumed) advance();
            });
        } catch (Exception e) {
            if (copy != null) copy.delete();
            String error = e instanceof IllegalStateException ? e.getMessage() : "读取更新包失败，请重新选择";
            activity.runOnUiThread(() -> { busy = false; if (!activity.isDestroyed()) message(error); });
        }
    }

    private static byte[][] signers(PackageInfo info) {
        if (info.signingInfo == null) return null;
        Signature[] signatures = info.signingInfo.getApkContentsSigners();
        byte[][] result = new byte[signatures.length][];
        for (int i = 0; i < signatures.length; i++) result[i] = signatures[i].toByteArray();
        return result;
    }

    private void advance() {
        if (pending == null || waitingAccess || !resumed || activity.isDestroyed()) return;
        if (!activity.getPackageManager().canRequestPackageInstalls()) {
            waitingAccess = true;
            message("首次更新请允许DSH自设UI安装应用，然后返回");
            try {
                activity.startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + activity.getPackageName())), INSTALL_ACCESS);
            } catch (Exception e) { waitingAccess = false; clear(); message("请在文件管理器直接安装新版APK"); }
            return;
        }
        File file = pending; pending = null;
        new Thread(() -> install(file), "dsh-update-install").start();
    }

    private void install(File file) {
        PackageInstaller installer = activity.getPackageManager().getPackageInstaller();
        int sessionId = -1;
        try {
            PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            params.setAppPackageName(activity.getPackageName()); params.setSize(file.length());
            params.setInstallReason(PackageManager.INSTALL_REASON_USER);
            if (Build.VERSION.SDK_INT >= 31) params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_REQUIRED);
            sessionId = installer.createSession(params);
            try (PackageInstaller.Session session = installer.openSession(sessionId)) {
                try (InputStream input = new FileInputStream(file);
                     OutputStream output = session.openWrite("base.apk", 0, file.length())) {
                    byte[] buffer = new byte[16384]; int count;
                    while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
                    session.fsync(output);
                }
                Intent result = new Intent(activity, UpdateResultActivity.class).setAction("io.dsh.customui.UPDATE_RESULT");
                int flags = PendingIntent.FLAG_UPDATE_CURRENT;
                if (Build.VERSION.SDK_INT >= 31) flags |= PendingIntent.FLAG_MUTABLE;
                PendingIntent callback = PendingIntent.getActivity(activity, sessionId, result, flags);
                session.commit(callback.getIntentSender());
            }
        } catch (Exception e) {
            if (sessionId != -1) try { installer.abandonSession(sessionId); } catch (Exception ignored) {}
            activity.runOnUiThread(() -> { if (!activity.isDestroyed()) message("更新未提交，请在文件管理器安装新版APK"); });
        } finally {
            file.delete(); activity.runOnUiThread(() -> busy = false);
        }
    }

    private void clear() { if (pending != null) pending.delete(); pending = null; busy = false; }
    private void message(String text) { Toast.makeText(activity, text, Toast.LENGTH_LONG).show(); }
}
