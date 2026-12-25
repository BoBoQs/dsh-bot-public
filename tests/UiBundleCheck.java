package io.dsh.customui;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.MessageDigest;
import java.security.Signature;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/** Executes the production parser/policy on signed and malformed ZIP bytes, on the JVM. */
public final class UiBundleCheck {
    static KeyPair identity;
    static int checks;
    static final byte[] HTML = "<!doctype html><script>window.__DSH_NATIVE_IME__={protocol:1}</script>".getBytes(StandardCharsets.UTF_8);

    static Map<String,String> metadata() throws Exception {
        Map<String,String> values = new LinkedHashMap<>();
        values.put("format", "dsh-ui-bundle-1"); values.put("applicationId", "io.dsh.customui");
        values.put("version", "17.4.60"); values.put("versionCode", "1704060"); values.put("minimumApkVersionCode", "1704059");
        for (String key : new String[]{"nativeImeProtocol", "uiUpdateProtocol", "bridgeProtocol", "bridgeDataSchema"}) values.put(key, "1");
        StringBuilder hex = new StringBuilder();
        for (byte value : MessageDigest.getInstance("SHA-256").digest(HTML)) hex.append(String.format("%02x", value & 255));
        values.put("sha256", hex.toString()); return values;
    }
    static LinkedHashMap<String,byte[]> members(Map<String,String> values, byte[] html, KeyPair signer) throws Exception {
        StringBuilder text = new StringBuilder(); for (Map.Entry<String,String> entry : values.entrySet()) text.append(entry.getKey()).append('=').append(entry.getValue()).append('\n');
        byte[] properties = text.toString().getBytes(StandardCharsets.US_ASCII);
        Signature signature = Signature.getInstance("SHA256withRSA"); signature.initSign(signer.getPrivate()); signature.update(properties);
        LinkedHashMap<String,byte[]> entries = new LinkedHashMap<>();
        entries.put("index.html", html); entries.put("ui.properties", properties); entries.put("signature.bin", signature.sign()); return entries;
    }
    static byte[] zip(Map<String,byte[]> entries) throws Exception {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(bytes)) {
            for (Map.Entry<String,byte[]> entry : entries.entrySet()) { zip.putNextEntry(new ZipEntry(entry.getKey())); zip.write(entry.getValue()); zip.closeEntry(); }
        }
        return bytes.toByteArray();
    }
    static UiBundle read(byte[] bytes) throws Exception { return UiBundle.read(new ByteArrayInputStream(bytes), identity.getPublic()); }
    static void pass(boolean condition, String label) { if (!condition) throw new AssertionError(label); checks++; }
    static void reject(byte[] bytes, String label) throws Exception {
        try { read(bytes); } catch (Exception expected) { checks++; return; }
        throw new AssertionError(label);
    }
    public static void main(String[] args) throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA"); generator.initialize(2048); identity = generator.generateKeyPair();
        LinkedHashMap<String,byte[]> entries = members(metadata(), HTML, identity);
        UiBundle valid = read(zip(entries));
        pass(valid.version.equals("17.4.60") && java.util.Arrays.equals(valid.html, HTML), "authenticated bytes preserved");
        pass(valid.error("io.dsh.customui",1704059,1704059) == null, "compatible UI-only update on an older native APK");
        pass(valid.error("io.dsh.customui",1704059,1704060) != null, "same UI version rejected");
        pass(valid.error("io.dsh.customui",1704059,1704061) != null, "downgrade rejected");
        pass(valid.error("io.dsh.customui",1704058,1704058).contains("APK"), "new native shell required");
        pass(valid.error("another.package",1704059,1704059) != null, "different app rejected");
        for (String key : new String[]{"nativeImeProtocol","uiUpdateProtocol","bridgeProtocol","bridgeDataSchema"}) {
            Map<String,String> incompatible = metadata(); incompatible.put(key,"2");
            pass(read(zip(members(incompatible,HTML,identity))).error("io.dsh.customui",1704059,1704059).contains("APK"),key+" incompatible");
        }
        entries.put("index.html", (new String(HTML,StandardCharsets.UTF_8)+"changed").getBytes(StandardCharsets.UTF_8)); reject(zip(entries), "changed HTML rejected");
        reject(zip(members(metadata(),HTML,generator.generateKeyPair())), "different signing key rejected");
        entries = members(metadata(),HTML,identity); entries.get("signature.bin")[0] ^= 1; reject(zip(entries), "damaged signature");
        entries = members(metadata(),HTML,identity); entries.remove("signature.bin"); reject(zip(entries), "missing signature");
        entries = members(metadata(),HTML,identity); entries.put("../outside.html",HTML); reject(zip(entries), "traversal path");
        entries = members(metadata(),HTML,identity); entries.put("/index.html",HTML); reject(zip(entries), "absolute path");
        entries = members(metadata(),HTML,identity); entries.put("folder/",new byte[0]); reject(zip(entries), "directory entry");
        entries = members(metadata(),HTML,identity); entries.put("extra.txt",HTML); reject(zip(entries), "extra resource rejected");
        entries = members(metadata(),HTML,identity); entries.put("index.html",new byte[UiBundle.MAX_HTML+1]); reject(zip(entries), "inflated HTML bound");
        entries = members(metadata(),HTML,identity); entries.put("ui.properties",new byte[4097]); reject(zip(entries), "metadata size bound");
        entries = members(metadata(),HTML,identity); entries.put("signature.bin",new byte[513]); reject(zip(entries), "signature size bound");
        reject(new byte[UiBundle.MAX_ARCHIVE+1], "archive input bound"); reject(HTML, "plain HTML is not a package");
        entries = members(metadata(),HTML,identity); entries.put("jndex.html",HTML);
        byte[] duplicate = zip(entries);
        for(int i=0;i<duplicate.length-10;i++) {
            byte[] needle = "jndex.html".getBytes(StandardCharsets.US_ASCII); boolean found = true;
            for(int j=0;j<needle.length;j++) if(duplicate[i+j]!=needle[j]) {found=false;break;}
            if(found) duplicate[i]=(byte)'i';
        }
        reject(duplicate, "duplicate resource");
        for(String value : new String[]{"-1","0","2147483648","no-number"}) {
            Map<String,String> bad = metadata(); bad.put("versionCode",value); reject(zip(members(bad,HTML,identity)), "invalid version code");
        }
        Map<String,String> bad = metadata(); bad.put("format","another-format"); reject(zip(members(bad,HTML,identity)), "unknown format");
        bad=metadata();bad.put("version","release-name");reject(zip(members(bad,HTML,identity)), "non-numeric version");
        if (args.length == 2) {
            java.security.PublicKey actualKey = java.security.KeyFactory.getInstance("RSA").generatePublic(new java.security.spec.X509EncodedKeySpec(java.nio.file.Files.readAllBytes(java.nio.file.Paths.get(args[1]))));
            try (java.io.InputStream source = java.nio.file.Files.newInputStream(java.nio.file.Paths.get(args[0]))) {
                UiBundle actual = UiBundle.read(source,actualKey);
                pass(actual.version.equals("17.4.59") && actual.versionCode == 1704059 && actual.minimumApkCode == 1704059, "real delivered signed package decoded");
                pass(actual.error("io.dsh.customui",1704059,1704059)!=null, "real current package rejects repeat import");
            }
        }
        System.out.println("{\"checks\":"+checks+",\"passed\":true,\"android\":false,\"testKeyOnly\":true}");
    }
}
