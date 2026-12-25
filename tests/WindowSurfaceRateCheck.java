package io.dsh.customui;

/** Production projection/lifecycle checks. Does not model Android input or OEM display policy. */
public final class WindowSurfaceRateCheck {
    private static int checks;
    private static void expect(boolean result, String message) {
        if (!result) throw new AssertionError(message);
        checks++;
    }
    private static final class Driver implements WindowSurfaceFrameRate.Driver {
        long token;
        float hz;
        int writes, registrations, cancels;
        boolean reject;
        Runnable callback;
        public long surfaceToken() { return token; }
        public boolean submit(float value) {
            if (reject) { token = 0; return false; }
            hz = value; writes++; return true;
        }
        public void afterFrame(Runnable value) { callback = value; registrations++; }
        public void cancelAfterFrame(Runnable value) {
            if (callback == value) callback = null;
            cancels++;
        }
        void frame() { Runnable value = callback; callback = null; if (value != null) value.run(); }
    }
    public static void main(String[] args) {
        Driver d = new Driver();
        WindowSurfaceFrameRate p = new WindowSurfaceFrameRate(d);
        expect(!p.request(120), "uncreated Surface does not pretend to submit");
        expect(!p.ready() && p.submittedHz() == 0 && d.writes == 0, "no readiness or submitted120 before binding");
        d.token = 1; p.onDraw();
        expect(p.ready() && p.submittedHz() == 0, "ready Surface distinguished from committed request");
        expect(d.registrations == 1 && d.writes == 0, "first real draw waits for frame commit");
        for (int i = 0; i < 1000; i++) p.onDraw();
        expect(d.registrations == 1, "only one pending real-frame callback");
        d.frame();
        expect(p.submittedHz() == 120 && d.hz == 120 && d.writes == 1, "original Surface receives120 after real frame");
        for (int i = 0; i < 1000; i++) { p.onDraw(); p.request(120); }
        expect(d.writes == 1 && d.registrations == 1, "steady real draws and moves do not resubmit native vote");
        p.windowHintsChanged(); p.onDraw(); d.frame();
        expect(d.writes == 2 && d.registrations == 2, "toolkit-window transition gets one final confirmation");
        p.request(0);
        expect(d.hz == 0 && p.submittedHz() == 0, "idle clears actual producer vote");
        p.request(120); p.onDraw(); Runnable late = d.callback;
        expect(d.hz == 120 && d.callback != null, "next interaction submits and confirms once");
        p.request(0);
        expect(d.callback == null && d.cancels == 1, "background cancels pending confirmation");
        late.run();
        expect(d.hz == 0, "already captured callback cannot restore an old high request");
        p.request(120); p.onDraw(); d.frame(); int previous = d.writes;
        d.token = 2; p.onDraw();
        expect(p.ready() && p.submittedHz() == 0, "new native producer does not inherit old submittedHz");
        d.frame();
        expect(d.hz == 120 && d.writes == previous + 1, "same-wrapper native recreation reprojects desired120");
        d.token = 0; p.onDraw();
        expect(!p.ready() && p.submittedHz() == 0, "destroyed producer clears evidence");
        p.request(0); d.token = 3; p.onDraw(); d.frame();
        expect(d.hz == 0, "Surface created while idle receives default");
        p.request(120); p.onDraw(); late = d.callback; previous = d.writes; p.close();
        expect(d.hz == 0 && d.writes == previous + 1, "close clears borrowed producer vote");
        previous = d.writes; late.run(); p.request(120); p.onDraw();
        expect(d.writes == previous && !p.ready(), "close is final; callbacks and input cannot request again");
        Driver bad = new Driver(); bad.token = 9; bad.reject = true;
        WindowSurfaceFrameRate failed = new WindowSurfaceFrameRate(bad);
        expect(!failed.request(120) && !failed.ready() && failed.submittedHz() == 0, "rejected native submission is not success");
        Driver safe = new Driver(); safe.token = 10;
        WindowSurfaceFrameRate invalid = new WindowSurfaceFrameRate(safe);
        invalid.request(120); invalid.request(Float.NaN);
        expect(safe.hz == 0, "NaN clears high vote");
        invalid.request(120); invalid.request(144);
        expect(safe.hz == 0, "out-of-target rate cannot persist a high vote");
        System.out.println(checks + " production Surface-projection checks passed; no Android touch or Hz/FPS measured.");
    }
}
