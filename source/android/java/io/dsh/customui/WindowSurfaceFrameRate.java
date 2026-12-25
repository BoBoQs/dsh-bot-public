package io.dsh.customui;

/** Projection only: AdaptiveRefreshRate remains the sole activity/deadline owner. */
final class WindowSurfaceFrameRate {
    interface Driver {
        long surfaceToken();
        boolean submit(float hz);
        void afterFrame(Runnable callback);
        void cancelAfterFrame(Runnable callback);
    }
    private final Driver driver;
    private final Runnable confirm = this::afterFrame;
    private long token;
    private float desiredHz, submittedHz = Float.NaN;
    private boolean needsConfirmation, queued, closed;

    WindowSurfaceFrameRate(Driver driver) { this.driver = driver; }
    boolean ready() { return !closed && token != 0; }
    float submittedHz() { return ready() && Float.isFinite(submittedHz) ? submittedHz : 0; }

    boolean request(float hz) {
        if (closed) return false;
        desiredHz = Float.isFinite(hz) && hz > 0 && hz <= 120.5f ? hz : 0;
        if (desiredHz == 0) cancelConfirmation();
        long current = driver.surfaceToken();
        if (!bind(current)) return false;
        if (Float.compare(submittedHz, desiredHz) == 0) return false;
        boolean changed = submit();
        needsConfirmation = changed && desiredHz > 0;
        return changed;
    }

    // The toolkit may write its own vote during this traversal. Confirm once after
    // an actual rendered frame, never by generating frames or rewriting every draw.
    void onDraw() {
        if (closed) return;
        if (!bind(driver.surfaceToken())) return;
        if (!Float.isFinite(submittedHz)) needsConfirmation = true;
        if (needsConfirmation && !queued) {
            queued = true; driver.afterFrame(confirm);
        }
    }
    void windowHintsChanged() {
        if (!closed && desiredHz > 0) needsConfirmation = true;
    }
    private boolean bind(long current) {
        if (current == token) return current != 0;
        token = current; submittedHz = Float.NaN;
        needsConfirmation = current != 0;
        return current != 0;
    }
    private boolean submit() {
        if (!driver.submit(desiredHz)) {
            token = 0; submittedHz = Float.NaN; needsConfirmation = false;
            return false;
        }
        submittedHz = desiredHz; return true;
    }
    private void afterFrame() {
        queued = false;
        if (closed || !bind(driver.surfaceToken())) return;
        needsConfirmation = false;
        submit();
    }
    private void cancelConfirmation() {
        if (queued) driver.cancelAfterFrame(confirm);
        queued = false; needsConfirmation = false;
    }
    void close() {
        if (closed) return;
        request(0); cancelConfirmation(); closed = true; token = 0;
    }
}
