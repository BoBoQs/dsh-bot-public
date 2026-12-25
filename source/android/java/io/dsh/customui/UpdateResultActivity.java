package io.dsh.customui;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Bundle;
import android.widget.Toast;

/** Explicit, non-exported callback target for the system installation session. */
public final class UpdateResultActivity extends Activity {
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        Intent result = getIntent();
        int status = result.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirmation = result.getParcelableExtra(Intent.EXTRA_INTENT);
            if (confirmation != null) {
                try { startActivity(confirmation); }
                catch (Exception e) { abort(result); Toast.makeText(this, "无法打开系统安装确认，请从文件管理器安装", Toast.LENGTH_LONG).show(); }
            } else {
                abort(result); Toast.makeText(this, "未收到系统安装确认，请从文件管理器安装", Toast.LENGTH_LONG).show();
            }
        } else if (status == PackageInstaller.STATUS_SUCCESS) {
            startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP));
            Toast.makeText(this, "更新完成", Toast.LENGTH_SHORT).show();
        } else {
            Toast.makeText(this, "更新未完成，当前版本保持", Toast.LENGTH_LONG).show();
        }
        finish();
    }
    private void abort(Intent result) {
        int id = result.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, -1);
        if (id != -1) try { getPackageManager().getPackageInstaller().abandonSession(id); } catch (Exception ignored) {}
    }
}
