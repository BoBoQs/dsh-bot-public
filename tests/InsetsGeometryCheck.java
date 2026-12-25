import io.dsh.customui.InsetsGeometry;

public class InsetsGeometryCheck {
    private static int checks;
    private static void expected(int actual, int expected, String name) {
        if (actual != expected) throw new AssertionError(name+": "+actual+" != "+expected);
        checks++;
    }
    public static void main(String[] args) {
        expected(InsetsGeometry.overlap(2400, 0, 2400, 810), 810, "full window");
        expected(InsetsGeometry.overlap(2400, 84, 2316, 810), 810, "cutout handled outside WebView");
        expected(InsetsGeometry.overlap(2400, 100, 1500, 810), 10, "partial intersection");
        expected(InsetsGeometry.overlap(2400, 100, 1000, 810), 0, "WebView above keyboard");
        expected(InsetsGeometry.overlap(2400, 1800, 300, 810), 300, "entire view covered");
        expected(InsetsGeometry.overlap(2400, 0, 2400, 0), 0, "hardware or floating zero inset");
        expected(InsetsGeometry.overlap(1080, 48, 1032, 440), 440, "landscape");
        expected(InsetsGeometry.overlap(0, 0, 2400, 810), 0, "unmeasured window");
        expected(InsetsGeometry.overlap(2400, 0, 0, 810), 0, "unmeasured view");
        expected(InsetsGeometry.overlap(2400, 0, 2400, -1), 0, "negative inset");
        expected(InsetsGeometry.overlap(2400, 0, 2400, 3000), 2400, "clamp to physical view");
        for (int bottom : new int[]{810, 600, 400, 160, 0})
            expected(InsetsGeometry.overlap(2400, 84, 2316, bottom), bottom, "closing inset "+bottom);
        System.out.println(checks+" physical Android intersection checks passed; no device rendering claims.");
    }
}
