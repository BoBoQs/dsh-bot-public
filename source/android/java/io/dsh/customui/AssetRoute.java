package io.dsh.customui;

import java.net.URI;

/** Only the app's main document is bundled; every API request stays local HTTP. */
public final class AssetRoute {
    private AssetRoute() {}
    public static boolean matches(String url, String method, boolean mainFrame) {
        if (!mainFrame || !"GET".equals(method)) return false;
        try {
            URI uri = new URI(url);
            String path = uri.getPath();
            return "http".equals(uri.getScheme()) && "127.0.0.1".equals(uri.getHost())
                && uri.getPort() == 8765 && uri.getRawUserInfo() == null
                && uri.getRawQuery() == null && ("/".equals(path) || "".equals(path));
        } catch (Exception e) { return false; }
    }
}
