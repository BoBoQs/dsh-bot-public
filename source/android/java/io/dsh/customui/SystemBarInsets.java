package io.dsh.customui;

/** Stable content safe edges; the full-window WebView never receives this as padding. */
public final class SystemBarInsets {
    private int windowWidth = -1, windowHeight = -1;
    private int left, top, right, bottom;

    public void update(int width, int height, int left, int top, int right, int bottom,
                       boolean imeActive) {
        // Freeze even while the closing IME has already reported invisible.
        // A real window resize (rotation/multi-window) still needs a new frame.
        if (windowWidth == width && windowHeight == height && imeActive) return;
        windowWidth = width; windowHeight = height;
        this.left = Math.max(0, left); this.top = Math.max(0, top);
        this.right = Math.max(0, right); this.bottom = Math.max(0, bottom);
    }

    public int left() { return left; }
    public int top() { return top; }
    public int right() { return right; }
    public int bottom() { return bottom; }
}
