package io.dsh.customui;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.util.AtomicFile;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.security.PublicKey;
import java.security.cert.CertificateFactory;

/** One owner for selected UI packages, durable resources and an atomic activation. */
final class UiUpdater {
    private static final int PICK_UI = 53;
    private final Activity activity;
    private final Runnable reload;
    private final AtomicFile file;
    private final long apkCode;
    private PublicKey key;
    private volatile UiBundle current;
    private UiBundle pending;
    private AlertDialog confirmation;
    private boolean pendingApproved;
    private boolean busy, resumed, reloadPending;
    private volatile boolean destroyed;

    UiUpdater(Activity activity, Runnable reload) {
        this.activity = activity; this.reload = reload;
        // 97 restores the bundled blue/silver UI once, without deleting the old
        // selected archive. Keep this new path in later hosts so new selections persist.
        file = new AtomicFile(new File(activity.getFilesDir(), "dsh-selected-ui.zip"));
        long code = 0;
        try {
            PackageInfo installed = activity.getPackageManager().getPackageInfo(activity.getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES);
            code = installed.getLongVersionCode();
            android.content.pm.Signature[] signers = installed.signingInfo.getApkContentsSigners();
            if (signers.length != 1) throw new IllegalStateException();
            key = CertificateFactory.getInstance("X.509").generateCertificate(new ByteArrayInputStream(signers[0].toByteArray())).getPublicKey();
        } catch (Exception ignored) { /* Disable imports if the installed identity cannot be read. */ }
        apkCode = code;
    }

    void restore(Runnable ready) {
        new Thread(() -> {
            UiBundle selected = null;
            try (InputStream source = file.openRead()) {
                UiBundle saved = UiBundle.read(source, key);
                if (saved.compatibilityError(activity.getPackageName(), apkCode) == null && saved.versionCode > apkCode) selected = saved;
            } catch (Exception ignored) {}
            final UiBundle authenticated = selected;
            activity.runOnUiThread(() -> {
                if (destroyed) return;
                current = authenticated;
                if (authenticated == null) file.delete();
                ready.run();
            });
        }, "dsh-ui-restore").start();
    }

    InputStream page() throws Exception {
        UiBundle selected = current;
        return selected == null ? activity.getAssets().open("index.html") : new ByteArrayInputStream(selected.html);
    }
    String version() { UiBundle selected = current; return selected == null ? null : selected.version; }
    boolean isBusy() { return busy; }
    void onResume() { resumed = true; advance(); if (reloadPending) { reloadPending = false; reload.run(); } }
    void onPause() { resumed = false; }
    void onDestroy() {
        destroyed = true; pending = null; pendingApproved = false;
        if (confirmation != null) { confirmation.setOnCancelListener(null); confirmation.dismiss(); confirmation = null; }
    }

    void begin() {
        if (busy) { message("请先完成当前界面更新"); return; }
        if (destroyed || !resumed) return;
        if (key == null) { message("无法核对应用签名，请重新安装正式APK"); return; }
        Intent choose = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        choose.addCategory(Intent.CATEGORY_OPENABLE); choose.setType("*/*");
        choose.putExtra(Intent.EXTRA_LOCAL_ONLY, true);
        busy = true;
        try { activity.startActivityForResult(choose, PICK_UI); }
        catch (Exception e) { busy = false; message("无法打开文件选择器"); }
    }

    boolean result(int request, int result, Intent data) {
        if (request != PICK_UI) return false;
        if (result != Activity.RESULT_OK || data == null || data.getData() == null) { busy = false; return true; }
        Uri source = data.getData();
        if (!"content".equals(source.getScheme())) { busy = false; message("请选择手机文件中的界面更新包"); return true; }
        message("正在检查界面更新包");
        new Thread(() -> prepare(source), "dsh-ui-import").start();
        return true;
    }

    private void prepare(Uri source) {
        final UiBundle candidate;
        try (InputStream input = activity.getContentResolver().openInputStream(source)) {
            if (input == null) throw new java.io.IOException("无法读取界面更新包");
            candidate = UiBundle.read(input, key);
            String error = candidate.compatibilityError(activity.getPackageName(), apkCode);
            if (error != null) throw new java.io.IOException(error);
        } catch (Exception e) { failed(e); return; }
        activity.runOnUiThread(() -> {
            if (destroyed || activity.isFinishing()) { busy = false; return; }
            pending = candidate; pendingApproved = false; advance();
        });
    }

    /** Version direction is decided only after authentication, on the UI owner. */
    private void advance() {
        if (destroyed || !resumed || activity.isFinishing() || pending == null || confirmation != null) return;
        final UiBundle candidate = pending;
        UiBundle active = current;
        long activeCode = active == null ? apkCode : active.versionCode;
        if (candidate.versionCode == activeCode) {
            pending = null; pendingApproved = false; busy = false;
            message("当前已是 " + candidate.version + "，无需重复导入"); return;
        }
        final boolean rollback = candidate.versionCode < activeCode;
        if (rollback && !pendingApproved) {
            String from = active == null ? "APK内置界面" : active.version;
            confirmation = new AlertDialog.Builder(activity)
                .setTitle("回退界面")
                .setMessage("将从 " + from + " 回退到 " + candidate.version + "。是否继续？")
                .setNegativeButton("取消", (dialog, which) -> cancel(candidate))
                .setPositiveButton("回退到 " + candidate.version, (dialog, which) -> {
                    if (destroyed || pending != candidate) return;
                    confirmation = null;
                    pendingApproved = true; advance();
                }).create();
            confirmation.setOnCancelListener(dialog -> cancel(candidate));
            confirmation.show(); return;
        }
        pending = null; pendingApproved = false;
        new Thread(() -> save(candidate, rollback), "dsh-ui-activate").start();
    }

    private void cancel(UiBundle candidate) {
        if (pending != candidate) return;
        confirmation = null;
        pending = null; pendingApproved = false; busy = false;
        if (!destroyed) message("已取消回退，当前界面保持");
    }

    private void save(UiBundle candidate, boolean rollback) {
        try {
            synchronized (this) {
                if (destroyed) return;
                FileOutputStream output = null;
                try {
                    output = file.startWrite(); output.write(candidate.archive);
                    output.getFD().sync(); file.finishWrite(output); output = null;
                } catch (Exception e) {
                    if (output != null) file.failWrite(output);
                    throw new java.io.IOException("界面更新未保存，当前页面保持");
                }
                current = candidate;
            }
            activity.runOnUiThread(() -> {
                busy = false;
                if (destroyed || activity.isFinishing()) return;
                message((rollback ? "界面已回退至 " : "界面已更新至 ") + candidate.version);
                if (resumed) reload.run(); else reloadPending = true;
            });
        } catch (Exception e) { failed(e); }
    }

    private void failed(Exception e) {
        activity.runOnUiThread(() -> {
            busy = false; pending = null; pendingApproved = false;
            if (!destroyed) message(e instanceof java.io.IOException ? e.getMessage() : "界面包检查失败，当前页面保持");
        });
    }

    synchronized boolean fallback() {
        if (current == null) return false;
        current = null; file.delete();
        message("新界面未能启动，已恢复APK内置页面");
        return true;
    }
    private void message(String text) { Toast.makeText(activity, text, Toast.LENGTH_LONG).show(); }
}
