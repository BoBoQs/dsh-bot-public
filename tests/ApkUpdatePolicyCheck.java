import io.dsh.customui.AssetRoute;
import io.dsh.customui.UpdatePolicy;

public class ApkUpdatePolicyCheck {
    private static int routes, updates;
    private static void route(String url, String method, boolean main, boolean expected) {
        if (AssetRoute.matches(url, method, main) != expected) throw new AssertionError("route: "+url);
        routes++;
    }
    private static void update(String packageName, long version, byte[][] installed, byte[][] selected, boolean expected) {
        boolean accepted = UpdatePolicy.error("io.dsh.customui", 1704058, installed, packageName, version, selected) == null;
        if (accepted != expected) throw new AssertionError("update: "+packageName+" / "+version);
        updates++;
    }
    public static void main(String[] args) {
        route("http://127.0.0.1:8765/", "GET", true, true);
        route("http://127.0.0.1:8765", "GET", true, true);
        route("http://127.0.0.1:8765/#keyboard-debug", "GET", true, true);
        route("http://127.0.0.1:8765/api/bootstrap", "GET", false, false);
        route("http://127.0.0.1:8765/api/bootstrap", "GET", true, false);
        route("http://127.0.0.1:8765/", "POST", true, false);
        route("http://127.0.0.1:8765/", "GET", false, false);
        route("http://127.0.0.1:8766/", "GET", true, false);
        route("https://127.0.0.1:8765/", "GET", true, false);
        route("http://localhost:8765/", "GET", true, false);
        route("http://127.0.0.1:8765/?from=browser", "GET", true, false);
        route("http://other@127.0.0.1:8765/", "GET", true, false);
        route("file:///android_asset/index.html", "GET", true, false);
        route(null, "GET", true, false);
        route("malformed url", "GET", true, false);
        byte[][] cert = new byte[][]{new byte[]{1,2,3}}, same = new byte[][]{new byte[]{1,2,3}};
        update("io.dsh.customui", 1704059, cert, same, true);
        update("io.other.app", 1704059, cert, same, false);
        update(null, 1704059, cert, same, false);
        update("io.dsh.customui", 1704058, cert, same, false);
        update("io.dsh.customui", 1704057, cert, same, false);
        update("io.dsh.customui", 1704059, cert, new byte[][]{new byte[]{1,2,4}}, false);
        update("io.dsh.customui", 1704059, cert, null, false);
        update("io.dsh.customui", 1704059, null, same, false);
        update("io.dsh.customui", 1704059, cert, new byte[0][], false);
        update("io.dsh.customui", 1704059, cert, new byte[][]{same[0],new byte[]{4}}, false);
        update("io.dsh.customui", 1704059, new byte[][]{new byte[0]}, new byte[][]{new byte[0]}, false);
        System.out.println(routes+" bundled route and "+updates+" APK selection policy checks passed; no Android installation claims.");
    }
}
