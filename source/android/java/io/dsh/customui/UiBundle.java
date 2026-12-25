package io.dsh.customui;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.PublicKey;
import java.security.Signature;
import java.util.HashMap;
import java.util.Map;
import java.util.Properties;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Authenticated, bounded UI and unified Full-Project Package resources.
 * Supports importing either the full project archive (DSH_v<version>.zip containing
 * manifest.json, dist/DSH_UI_v<version>.zip and dist/DSH_UI_v*.apk) or a direct
 * 3-entry signed UI bundle. Never extracts ZIP paths to the filesystem.
 */
final class UiBundle {
    static final int MAX_ARCHIVE = 8 * 1024 * 1024, MAX_PROJECT_ARCHIVE = 32 * 1024 * 1024, MAX_HTML = 6 * 1024 * 1024;
    final byte[] archive, html, embeddedApk;
    final String applicationId, version;
    final long versionCode, minimumApkCode;
    final int imeProtocol, updateProtocol, bridgeProtocol, dataSchema;

    private UiBundle(byte[] archive, byte[] html, Properties metadata, byte[] embeddedApk) throws IOException {
        this.archive = archive; this.html = html; this.embeddedApk = embeddedApk;
        applicationId = metadata.getProperty("applicationId"); version = metadata.getProperty("version");
        if (version == null || !version.matches("[0-9]+\\.[0-9]+\\.[0-9]+")) throw invalid();
        versionCode = positive(metadata, "versionCode"); minimumApkCode = positive(metadata, "minimumApkVersionCode");
        imeProtocol = (int) positive(metadata, "nativeImeProtocol");
        updateProtocol = (int) positive(metadata, "uiUpdateProtocol");
        bridgeProtocol = (int) positive(metadata, "bridgeProtocol");
        dataSchema = (int) positive(metadata, "bridgeDataSchema");
    }

    static UiBundle read(InputStream source, PublicKey trustedKey) throws Exception {
        byte[] raw = limited(source, MAX_PROJECT_ARCHIVE);
        return readBytes(raw, raw, trustedKey, true, null);
    }

    private static UiBundle readBytes(byte[] raw, byte[] archiveBytes, PublicKey trustedKey, boolean allowProjectPackage, byte[] parentApk) throws Exception {
        Map<String, byte[]> entries = new HashMap<>();
        boolean hasManifest = false;
        byte[] embeddedUiZip = null;
        byte[] embeddedApk = parentApk;
        boolean sawNonUiEntry = false;

        try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(raw))) {
            ZipEntry entry;
            while ((entry = zip.getNextEntry()) != null) {
                String name = entry.getName();
                if (name == null || name.startsWith("/") || name.contains("..")) throw invalid();
                if (entry.isDirectory()) {
                    if (!allowProjectPackage || !entries.isEmpty()) throw invalid();
                    sawNonUiEntry = true;
                    zip.closeEntry();
                    continue;
                }
                if ("index.html".equals(name) || "ui.properties".equals(name) || "signature.bin".equals(name)) {
                    if (sawNonUiEntry || entries.containsKey(name) || entries.size() >= 3) throw invalid();
                    int limit = "index.html".equals(name) ? MAX_HTML : ("ui.properties".equals(name) ? 4096 : 512);
                    entries.put(name, limited(zip, limit));
                } else if (allowProjectPackage && entries.isEmpty()) {
                    sawNonUiEntry = true;
                    if ("manifest.json".equals(name)) {
                        byte[] manifestBytes = limited(zip, 512 * 1024);
                        String manifestText = new String(manifestBytes, StandardCharsets.UTF_8);
                        if (manifestText.contains("\"applicationId\"") && manifestText.contains("\"frontend\"")) {
                            hasManifest = true;
                        }
                    } else if (name.matches("dist/DSH_UI_v[0-9]+\\.[0-9]+\\.[0-9]+\\.zip")) {
                        if (embeddedUiZip != null) throw invalid();
                        embeddedUiZip = limited(zip, MAX_ARCHIVE);
                    } else if (name.matches("dist/DSH_UI_v[0-9]+\\.[0-9]+\\.[0-9]+\\.apk")) {
                        embeddedApk = limited(zip, MAX_PROJECT_ARCHIVE);
                    } else {
                        drain(zip, MAX_PROJECT_ARCHIVE);
                    }
                } else {
                    throw invalid();
                }
                zip.closeEntry();
            }
        }

        if (sawNonUiEntry) {
            if (!allowProjectPackage || !hasManifest || embeddedUiZip == null) throw invalid();
            return readBytes(embeddedUiZip, archiveBytes, trustedKey, false, embeddedApk);
        }

        if (raw.length > MAX_ARCHIVE || entries.size() != 3) throw invalid();
        Signature signature = Signature.getInstance("SHA256withRSA");
        signature.initVerify(trustedKey); signature.update(entries.get("ui.properties"));
        if (!signature.verify(entries.get("signature.bin"))) throw new IOException("总工程包内嵌签名不匹配，请重新下载正式总工程包");
        Properties metadata = new Properties();
        metadata.load(new ByteArrayInputStream(entries.get("ui.properties")));
        if (metadata.size() != 10 || !"dsh-ui-bundle-1".equals(metadata.getProperty("format"))) throw invalid();
        byte[] html = entries.get("index.html");
        String expected = metadata.getProperty("sha256");
        if (expected == null || !expected.matches("[0-9a-f]{64}")
                || !expected.equals(hex(MessageDigest.getInstance("SHA-256").digest(html)))) throw new IOException("更新包内容校验失败，当前页面保持");
        if (html.length == 0 || !new String(html, StandardCharsets.UTF_8).contains("__DSH_NATIVE_IME__")) throw invalid();
        return new UiBundle(archiveBytes, html, metadata, embeddedApk);
    }

    String compatibilityError(String packageName, long apkCode) {
        if (!packageName.equals(applicationId)) return "请选择DSH自设UI的总工程包";
        if (minimumApkCode > apkCode || imeProtocol != 1 || updateProtocol != 1
                || bridgeProtocol != 1 || dataSchema != 1) return "该版本包含原生宿主升级，将通过总工程包内嵌APK覆盖安装";
        return null;
    }

    String error(String packageName, long apkCode, long currentUiCode) {
        String incompatible = compatibilityError(packageName, apkCode);
        if (incompatible != null) return incompatible;
        if (versionCode <= currentUiCode) return "请选择比当前版本更新的总工程包";
        return null;
    }

    private static long positive(Properties metadata, String name) throws IOException {
        try {
            String text = metadata.getProperty(name);
            if (text == null || !text.matches("[0-9]{1,10}")) throw invalid();
            long number = Long.parseLong(text);
            if (number <= 0 || number > Integer.MAX_VALUE) throw invalid();
            return number;
        } catch (NumberFormatException e) { throw invalid(); }
    }
    private static void drain(InputStream input, int limit) throws IOException {
        byte[] buffer = new byte[16384]; long total = 0; int count;
        while ((count = input.read(buffer)) != -1) {
            total += count;
            if (total > limit) throw new IOException("总工程包内单文件过大");
        }
    }
    private static byte[] limited(InputStream input, int limit) throws IOException {
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        byte[] buffer = new byte[16384]; int count;
        while ((count = input.read(buffer)) != -1) {
            if (output.size() + (long) count > limit) throw new IOException("更新包过大，请使用正式总工程包");
            output.write(buffer, 0, count);
        }
        return output.toByteArray();
    }
    private static String hex(byte[] bytes) {
        StringBuilder text = new StringBuilder();
        for (byte value : bytes) text.append(String.format(java.util.Locale.ROOT, "%02x", value & 255));
        return text.toString();
    }
    private static IOException invalid() { return new IOException("文件不是完整的DSH总工程包或签名更新包"); }
}
