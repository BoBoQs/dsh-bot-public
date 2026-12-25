package io.dsh.customui;

/** The actual intersection of the IME and this WebView, in physical pixels. */
public final class InsetsGeometry {
    private InsetsGeometry() {}

    public static int overlap(int windowHeight, int viewTop, int viewHeight, int imeBottom) {
        // Visibility may already be false during the native closing animation.
        if (imeBottom <= 0 || viewHeight <= 0 || windowHeight <= 0) return 0;
        int keyboardTop = Math.max(0, windowHeight - Math.max(0, imeBottom));
        int intersection = viewTop + viewHeight - Math.max(viewTop, keyboardTop);
        return Math.max(0, Math.min(viewHeight, intersection));
    }
}
