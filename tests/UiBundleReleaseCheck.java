package io.dsh.customui;

import java.nio.file.Files;
import java.nio.file.Paths;
import java.security.KeyFactory;
import java.security.PublicKey;
import java.security.spec.X509EncodedKeySpec;
import java.util.Arrays;

/** Validate the actual delivered resource package using the production parser. */
public final class UiBundleReleaseCheck {
    private static int checks;
    private static void check(boolean valid, String name) {
        if (!valid) throw new AssertionError(name);
        checks++;
    }
    public static void main(String[] args) throws Exception {
        if (args.length != 5) throw new IllegalArgumentException("bundle, public-key DER, formal HTML, UI version, installed APK code required");
        PublicKey key = KeyFactory.getInstance("RSA").generatePublic(new X509EncodedKeySpec(Files.readAllBytes(Paths.get(args[1]))));
        long apkCode = Long.parseLong(args[4]);
        UiBundle ui;
        try (java.io.InputStream input = Files.newInputStream(Paths.get(args[0]))) { ui = UiBundle.read(input, key); }
        String[] pieces = args[3].split("\\.");
        long uiCode = Long.parseLong(pieces[0]) * 100000 + Long.parseLong(pieces[1]) * 1000 + Long.parseLong(pieces[2]);
        check(ui.version.equals(args[3]) && ui.versionCode == uiCode, "actual UI version");
        check(ui.minimumApkCode == apkCode, "actual minimum APK");
        check(ui.compatibilityError("io.dsh.customui", apkCode) == null, "current APK accepts delivered resources");
        check(ui.error("io.dsh.customui", apkCode - 1, apkCode - 1) != null, "older APK rejected");
        check(ui.error("io.dsh.customui", apkCode, uiCode) != null, "repeat UI import rejected");
        check(ui.error("another.application", apkCode, apkCode) != null, "different application rejected");
        check(Arrays.equals(ui.html, Files.readAllBytes(Paths.get(args[2]))), "actual signed HTML equals formal source");
        check(ui.imeProtocol == 1 && ui.updateProtocol == 1 && ui.bridgeProtocol == 1 && ui.dataSchema == 1, "independent protocols unchanged");
        System.out.println("{\"checks\":" + checks + ",\"passed\":true,\"androidDevice\":false}");
    }
}
