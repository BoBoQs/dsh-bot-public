package io.dsh.customui;

import android.content.Context;
import android.os.Build;
import android.webkit.WebView;

/** Projects the host's vote at the same setter the WebView provider uses while drawing. */
final class RefreshRateWebView extends WebView {
    private boolean hostVoteEnforced;
    private float hostVote = Float.NaN, providerVote = Float.NaN;
    private long providerWrites, overridesPrevented;

    RefreshRateWebView(Context context) { super(context); }

    boolean setHostFrameRate(float rate, boolean enforce) {
        hostVote = rate;
        hostVoteEnforced = enforce;
        return applyFrameRate(rate);
    }

    @Override public void setRequestedFrameRate(float rate) {
        providerVote = rate;
        providerWrites++;
        if (hostVoteEnforced && !RefreshRatePolicy.sameVote(rate, hostVote)) overridesPrevented++;
        applyFrameRate(hostVoteEnforced ? hostVote : rate);
    }

    private boolean applyFrameRate(float rate) {
        if (Build.VERSION.SDK_INT < 35 || RefreshRatePolicy.sameVote(super.getRequestedFrameRate(), rate)) return false;
        // Do not invalidate, post work, or mutate window attributes from a provider draw.
        super.setRequestedFrameRate(rate);
        return true;
    }

    boolean isHostVoteEnforced() { return hostVoteEnforced; }
    float lastProviderVote() { return providerVote; }
    long providerWrites() { return providerWrites; }
    long overridesPrevented() { return overridesPrevented; }
    void resetFrameRateEvidence() { providerVote = Float.NaN; providerWrites = overridesPrevented = 0; }
}
