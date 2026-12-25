package io.dsh.customui;

/** Exercises the actual window projection, including the API 34 precedence boundary. */
public final class RefreshRateRequestCheck {
    private static int checks;
    private static void expect(boolean result, String label) {
        if (!result) throw new AssertionError(label); checks++;
    }
    public static void main(String[] args) {
        for (int api : new int[]{30,31,32,33}) {
            expect(RefreshRatePolicy.windowModeId(api,2,120.00001f)==2,"legacy available mode "+api);
            expect(RefreshRatePolicy.windowModeId(api,3,90f)==3,"legacy available90 "+api);
            expect(RefreshRatePolicy.windowModeId(api,2,0f)==0,"legacy idle release "+api);
        }
        for (int api : new int[]{34,35,36}) {
            expect(RefreshRatePolicy.windowModeId(api,2,120.00001f)==0,"Surface Hz preference must not be suppressed "+api);
            expect(RefreshRatePolicy.windowModeId(api,3,90f)==0,"Surface path still supports available90 "+api);
            expect(RefreshRatePolicy.windowModeId(api,2,0f)==0,"modern idle release "+api);
        }
        expect(RefreshRatePolicy.windowModeId(30,2,Float.NaN)==0,"invalid NaN release");
        expect(RefreshRatePolicy.windowModeId(30,2,Float.POSITIVE_INFINITY)==0,"invalid infinity release");
        expect(RefreshRatePolicy.windowModeId(30,2,-1f)==0,"negative release");
        expect(RefreshRatePolicy.windowModeId(30,-1,120f)==0,"invalid mode omitted");
        expect(RefreshRatePolicy.windowModeId(36,0,0f)==0,"native ARR no fixed mode");
        System.out.println("Window refresh API contract: "+checks+" checks passed; system adoption not measured.");
    }
}
