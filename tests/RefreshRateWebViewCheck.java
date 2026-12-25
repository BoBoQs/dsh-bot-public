package io.dsh.customui;

import android.content.Context;
import android.os.Build;
import android.webkit.WebView;

/** Replays provider writes against the production subclass; no phone/display emulation. */
public final class RefreshRateWebViewCheck {
    private static int checks;
    private static void expect(boolean value, String label) {
        if (!value) throw new AssertionError(label); checks++;
    }
    private static void rate(WebView view, float wanted, String label) {
        expect(Float.compare(view.getRequestedFrameRate(), wanted) == 0, label);
    }
    public static void main(String[] args) {
        Build.VERSION.SDK_INT = 36;
        WebView old = new WebView(new Context());
        old.setRequestedFrameRate(120f);
        old.setRequestedFrameRate(-4f); // AwContents.onDrawInner(), as seen in the 66 trace.
        rate(old, -4f, "regression fixture reproduces the old overwritten vote");
        RefreshRateWebView view = new RefreshRateWebView(new Context());
        rate(view, -4f, "constructor virtual call remains valid before host projection");
        expect(view.setHostFrameRate(120.00001f, true), "numeric host transition applied");
        int writes = view.platformWrites();
        view.resetFrameRateEvidence();
        float[] providerVotes = {-4f, 60f, Float.NaN, 30f, 0f};
        for (int i = 0; i < 20000; i++) view.setRequestedFrameRate(providerVotes[i % providerVotes.length]);
        rate(view, 120.00001f, "provider draw cannot replace numeric vote");
        expect(view.platformWrites() == writes, "repeated provider calls cause zero platform rewrites");
        expect(view.providerWrites() == 20000 && view.overridesPrevented() == 20000, "bounded primitive conflict evidence");
        expect(!view.setHostFrameRate(120.00001f, true), "same host vote is deduplicated");
        expect(view.setHostFrameRate(Float.NaN, true), "idle release applied");
        writes = view.platformWrites();
        for (int i = 0; i < 1000; i++) view.setRequestedFrameRate(-4f);
        rate(view, Float.NaN, "idle provider writes cannot retain high vote");
        expect(view.platformWrites() == writes, "DEFAULT NaN remains deduplicated");
        view.setHostFrameRate(120f, true);
        view.setHostFrameRate(Float.NaN, true); // pause/close use the same host projection.
        view.setRequestedFrameRate(120f);
        rate(view, Float.NaN, "provider cannot restore high vote after pause");
        expect(view.setHostFrameRate(-4f, false), "native ARR host hint applied");
        view.setRequestedFrameRate(30f);
        rate(view, 30f, "native ARR provider interval remains free to vote");
        view.setRequestedFrameRate(-4f);
        rate(view, -4f, "native ARR category hint passes through");
        expect(!view.isHostVoteEnforced(), "native ARR is not locked");
        view.resetFrameRateEvidence();
        expect(view.providerWrites() == 0 && view.overridesPrevented() == 0 && Float.isNaN(view.lastProviderVote()), "resume evidence reset");
        view.setHostFrameRate(90f, true);
        view.setRequestedFrameRate(60f);
        rate(view, 90f, "reconfiguration preserves selected available rate");
        Build.VERSION.SDK_INT = 34;
        writes = view.platformWrites();
        expect(!view.setHostFrameRate(120f, true), "old SDK host path skips new API");
        view.setRequestedFrameRate(-4f);
        expect(view.platformWrites() == writes, "old SDK provider path skips new API");
        System.out.println("WebView provider overwrite regression: " + checks + " checks passed; no device rendering measured.");
    }
}
