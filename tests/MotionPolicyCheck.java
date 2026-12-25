package io.dsh.customui;

/** JVM contract for the actual APK-owned profile; output feeds browser tests. */
public final class MotionPolicyCheck {
    public static void main(String[] args) {
        if (MotionPolicy.PROTOCOL != 1 || MotionPolicy.REVISION < 1)
            throw new AssertionError("Unsupported motion protocol");
        if (MotionPolicy.SMALL_MS >= MotionPolicy.LARGE_MS
            || MotionPolicy.SMALL_MS < MotionPolicy.LARGE_MS * .7)
            throw new AssertionError("Small cards must be only slightly faster");
        String[] curve = MotionPolicy.CURVE.split(",");
        if (curve.length != 4) throw new AssertionError("Bezier coordinates");
        for (String coordinate : curve) {
            double n = Double.parseDouble(coordinate);
            if (n < 0 || n > 1) throw new AssertionError("Overshooting curve");
        }
        if (MotionPolicy.FADE_OUT_SCALE != .5 || MotionPolicy.FADE_OUT_CAP_MS != 80)
            throw new AssertionError("105 visibility policy changed");
        System.out.println(MotionPolicy.webProfile());
    }
}
