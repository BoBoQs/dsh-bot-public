package io.dsh.customui;

import android.view.AttachedSurfaceControl;
import android.view.Surface;
import android.view.View;
import android.view.ViewTreeObserver;
import java.lang.reflect.Field;

/** Borrows the existing main-window producer; never creates, reparents or releases it. */
final class AndroidWindowSurfaceRate implements WindowSurfaceFrameRate.Driver {
    private final View decor;
    private final Runnable bindingChanged;
    private final Field nativeObject, surfaceLock;
    private AttachedSurfaceControl root;
    private Field surfaceField;
    private Surface surface;
    private ViewTreeObserver callbackObserver;
    private boolean ready, failed;
    private String error = "";
    private long submissions;

    AndroidWindowSurfaceRate(View decor, Runnable bindingChanged) {
        this.decor = decor; this.bindingChanged = bindingChanged;
        Field nativeField = null, lockField = null;
        try {
            // These three members are 'unsupported' (not blocked) in the verified
            // Android36 list. No hidden-API exemptions or blocked getters are used.
            nativeField = Surface.class.getDeclaredField("mNativeObject");
            lockField = Surface.class.getDeclaredField("mLock");
            nativeField.setAccessible(true); lockField.setAccessible(true);
        } catch (ReflectiveOperationException | RuntimeException failure) {
            failed = true; error = failure.getClass().getSimpleName();
        }
        nativeObject = nativeField; surfaceLock = lockField;
    }
    public long surfaceToken() {
        if (failed) return 0;
        try {
            AttachedSurfaceControl attached = decor.getRootSurfaceControl();
            if (attached == null) { setReady(false); return 0; }
            if (attached != root) {
                root = attached;
                surfaceField = attached.getClass().getField("mSurface");
            }
            Object value = surfaceField.get(attached);
            if (!(value instanceof Surface)) {
                fail("UnexpectedSurfaceType"); return 0;
            }
            surface = (Surface) value;
            // The native identity changes when the same Surface wrapper is reused.
            // Read under its own lock; this identity is never logged or exported.
            synchronized (surfaceLock.get(surface)) {
                long identity = nativeObject.getLong(surface);
                boolean valid = identity != 0 && surface.isValid();
                setReady(valid); return valid ? identity : 0;
            }
        } catch (ReflectiveOperationException | RuntimeException failure) {
            fail(failure.getClass().getSimpleName()); return 0;
        }
    }
    public boolean submit(float hz) {
        if (failed || surface == null) return false;
        try {
            surface.setFrameRate(hz,
                hz > 0 ? Surface.FRAME_RATE_COMPATIBILITY_AT_LEAST : Surface.FRAME_RATE_COMPATIBILITY_DEFAULT,
                Surface.CHANGE_FRAME_RATE_ALWAYS);
            submissions++; return true;
        } catch (RuntimeException failure) {
            fail(failure.getClass().getSimpleName()); return false;
        }
    }
    public void afterFrame(Runnable callback) {
        try {
            callbackObserver = decor.getViewTreeObserver();
            if (callbackObserver.isAlive()) callbackObserver.registerFrameCommitCallback(callback);
        } catch (RuntimeException failure) {
            fail(failure.getClass().getSimpleName());
        }
    }
    public void cancelAfterFrame(Runnable callback) {
        try {
            if (callbackObserver != null && callbackObserver.isAlive())
                callbackObserver.unregisterFrameCommitCallback(callback);
        } catch (RuntimeException failure) {
            fail(failure.getClass().getSimpleName());
        }
        callbackObserver = null;
    }
    private void setReady(boolean value) {
        if (ready == value) return;
        ready = value; bindingChanged.run();
    }
    private void fail(String reason) {
        if (failed) return;
        failed = true; error = reason; setReady(false); bindingChanged.run();
    }
    boolean failed() { return failed; }
    String error() { return error; }
    long submissions() { return submissions; }
}
