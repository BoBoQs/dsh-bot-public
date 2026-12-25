package io.dsh.customui;

import java.util.Arrays;

/** Gate selected files before handing installation to Android. */
public final class UpdatePolicy {
    private UpdatePolicy() {}
    public static String error(String installedPackage, long installedVersion, byte[][] installedSigners,
                               String selectedPackage, long selectedVersion, byte[][] selectedSigners) {
        if (installedPackage == null || !installedPackage.equals(selectedPackage)) return "请选择DSH自设UI的APK";
        if (installedSigners == null || selectedSigners == null || installedSigners.length != 1
            || selectedSigners.length != 1 || installedSigners[0] == null || selectedSigners[0] == null
            || installedSigners[0].length == 0 || !Arrays.equals(installedSigners[0], selectedSigners[0]))
            return "APK签名与当前应用不一致";
        if (selectedVersion <= installedVersion) return "请选择版本更新的APK";
        return null;
    }
}
