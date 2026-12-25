package io.dsh.customui;

/** Activity hints only: no persistent display mode, synthetic frame, or FPS estimate. */
final class RefreshRatePolicy {
    static final float TARGET_HZ = 120f;
    static final long LAUNCH_TAIL_MS = 2500, TOUCH_TAIL_MS = 1200, DRAW_TAIL_MS = 1200;
    static final long DRAW_PAIR_MS = 70, POLICY_DRAW_GUARD_MS = 100;
    private boolean active, touching;
    private long boostUntil, previousDraw = -1, ignoreDrawUntil;
    static boolean sameVote(float left, float right) { return Float.compare(left, right) == 0; }

    static int windowModeId(int androidApi, int selectedModeId, float requestedHz) {
        // API 34+ preferredRefreshRate is the window's Surface frame-rate preference.
        // Any nonzero preferredDisplayModeId suppresses that preference.
        if (androidApi >= 34 || !Float.isFinite(requestedHz) || requestedHz <= 0) return 0;
        return Math.max(0, selectedModeId);
    }

    static int highModeIndex(int width, int height, int currentModeId,
            int[] ids, int[] widths, int[] heights, float[] rates) {
        int best = -1;
        int length = Math.min(Math.min(ids.length, rates.length), Math.min(widths.length, heights.length));
        for (int i = 0; i < length; i++) {
            float rate = rates[i];
            if (ids[i] <= 0 || widths[i] != width || heights[i] != height
                    || !Float.isFinite(rate) || rate <= 0 || rate > TARGET_HZ + .5f) continue;
            if (best < 0 || rate > rates[best] + .01f
                    || (Math.abs(rate - rates[best]) <= .01f && ids[i] == currentModeId)) best = i;
        }
        return best;
    }

    boolean setActive(boolean value, long now) {
        if (active == value) return false;
        active = value; touching = false; previousDraw = -1; ignoreDrawUntil = 0;
        boostUntil = value ? now + LAUNCH_TAIL_MS : 0;
        return true;
    }
    boolean isActive() { return active; }
    void touch(boolean held, long now) {
        if (!active) return;
        touching = held; interact(now);
    }
    void interact(long now) {
        if (active) boostUntil = Math.max(boostUntil, now + TOUCH_TAIL_MS);
    }
    void draw(long now) {
        if (!active || now < ignoreDrawUntil) return;
        // Isolated paints (e.g. a blinking caret) do not open a new high-rate burst.
        if (isBoosted(now) || (previousDraw >= 0 && now > previousDraw && now - previousDraw <= DRAW_PAIR_MS))
            boostUntil = Math.max(boostUntil, now + DRAW_TAIL_MS);
        previousDraw = now;
    }
    void policyChanged(long now) {
        // Changing window hints may itself redraw: don't feed that paint back into a boost.
        ignoreDrawUntil = now + POLICY_DRAW_GUARD_MS; previousDraw = -1;
    }
    boolean isBoosted(long now) { return active && (touching || now < boostUntil); }
    long remainingMs(long now) {
        if (!active) return 0;
        return touching ? -1 : Math.max(0, boostUntil - now);
    }
}
