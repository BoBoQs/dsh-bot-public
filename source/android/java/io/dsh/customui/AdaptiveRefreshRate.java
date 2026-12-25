package io.dsh.customui;

/** One refresh-hint owner. Real input/draw callbacks drive the compatibility path. */
final class AdaptiveRefreshRate {
    interface Driver {
        long nowMs();
        boolean applyHints(boolean active, boolean highCategory, float hz, int modeId, boolean balanced);
        void post(Runnable callback, long delayMs);
        void cancel(Runnable callback);
    }
    private final Driver driver;
    private final RefreshRatePolicy policy = new RefreshRatePolicy();
    private boolean nativeArr, closed, updatePosted, expiryPosted;
    private float highHz, currentRequest;
    private int highModeId;
    private final Runnable update = this::updateAfterDraw;
    private final Runnable expiry = this::expire;

    AdaptiveRefreshRate(Driver driver) { this.driver = driver; }
    void configure(boolean arr, float highRate, int modeId) {
        if (closed) return;
        nativeArr = arr;
        highHz = Float.isFinite(highRate) && highRate > 0 && highRate <= RefreshRatePolicy.TARGET_HZ + .5f ? highRate : 0;
        highModeId = modeId > 0 ? modeId : 0;
        if (!compatibilityEnabled()) cancelCallbacks();
        syncWindow(); scheduleExpiry();
    }
    boolean usesNativeArr() { return nativeArr; }
    boolean isActive() { return policy.isActive(); }
    boolean isBoosted() { return compatibilityEnabled() && policy.isBoosted(driver.nowMs()); }
    float highHz() { return highHz; }
    void setActive(boolean active) {
        if (closed) return;
        policy.setActive(active, driver.nowMs());
        if (!active) cancelCallbacks();
        syncWindow(); scheduleExpiry();
    }
    void touch(boolean held) {
        if (closed || !policy.isActive()) return;
        policy.touch(held, driver.nowMs()); syncWindow(); scheduleExpiry();
    }
    void interact() {
        if (closed || !policy.isActive()) return;
        policy.interact(driver.nowMs()); syncWindow(); scheduleExpiry();
    }
    void draw() {
        if (closed || !policy.isActive() || !compatibilityEnabled()) return;
        policy.draw(driver.nowMs());
        // Never mutate window attributes during an Android drawing traversal.
        if (!updatePosted && policy.isBoosted(driver.nowMs()) && currentRequest == 0) {
            updatePosted = true; driver.post(update, 0);
        }
        scheduleExpiry();
    }
    private boolean compatibilityEnabled() { return !nativeArr && highHz > 60.5f; }
    private void syncWindow() {
        float request = !closed && compatibilityEnabled() && policy.isBoosted(driver.nowMs()) ? highHz : 0;
        currentRequest = request;
        boolean active = !closed && policy.isActive();
        if (driver.applyHints(active, active && nativeArr, request, request > 0 ? highModeId : 0,
                nativeArr || request == 0)) policy.policyChanged(driver.nowMs());
    }
    private void updateAfterDraw() {
        updatePosted = false;
        if (closed || !policy.isActive()) return;
        syncWindow(); scheduleExpiry();
    }
    private void scheduleExpiry() {
        long remaining = policy.remainingMs(driver.nowMs());
        if (closed || !compatibilityEnabled() || remaining <= 0) {
            if (expiryPosted) { driver.cancel(expiry); expiryPosted = false; }
            return;
        }
        // One queued expiry; ongoing real draws extend the deadline in primitive state.
        if (!expiryPosted) { expiryPosted = true; driver.post(expiry, remaining); }
    }
    private void expire() {
        expiryPosted = false;
        if (closed || !policy.isActive()) return;
        syncWindow(); scheduleExpiry();
    }
    private void cancelCallbacks() {
        driver.cancel(update); driver.cancel(expiry); updatePosted = false; expiryPosted = false;
    }
    void close() {
        if (closed) return;
        setActive(false); closed = true; cancelCallbacks();
    }
}
