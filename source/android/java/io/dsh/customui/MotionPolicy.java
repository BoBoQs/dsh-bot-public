package io.dsh.customui;

/** App-wide motion specification. Read-only data, never an animation owner. */
final class MotionPolicy {
    static final int PROTOCOL = 1;
    static final int REVISION = 1;
    static final int LARGE_MS = 400;
    static final int SMALL_MS = 320;
    // Monotonic, immediate response with a soft landing; no overshoot.
    static final String CURVE = "0.24,0.76,0.24,1";
    static final double FADE_OUT_SCALE = .5;
    static final int FADE_OUT_CAP_MS = 80;

    static String webProfile() {
        return "{\"protocol\":" + PROTOCOL + ",\"revision\":" + REVISION
            + ",\"largeMs\":" + LARGE_MS + ",\"smallMs\":" + SMALL_MS
            + ",\"curve\":[" + CURVE + "],\"fadeOutScale\":" + FADE_OUT_SCALE
            + ",\"fadeOutCapMs\":" + FADE_OUT_CAP_MS + "}";
    }
    private MotionPolicy() {}
}
