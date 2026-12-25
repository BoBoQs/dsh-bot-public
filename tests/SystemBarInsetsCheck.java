import io.dsh.customui.InsetsGeometry;
import io.dsh.customui.SystemBarInsets;

/** Production inset state and IME intersection, without an Android renderer. */
public class SystemBarInsetsCheck {
    private static int checks;
    private static void frame(SystemBarInsets p, int l, int t, int r, int b, String name) {
        if (p.left() != l || p.top() != t || p.right() != r || p.bottom() != b)
            throw new AssertionError(name + ": unexpected content frame");
        checks++;
    }
    private static void overlap(SystemBarInsets p, int windowHeight, int ime, int expected, String name) {
        int height = windowHeight - p.top() - p.bottom();
        int actual = InsetsGeometry.overlap(windowHeight, p.top(), height, ime);
        if (actual != expected) throw new AssertionError(name + ": " + actual + " != " + expected);
        checks++;
    }
    public static void main(String[] args) {
        SystemBarInsets p = new SystemBarInsets();
        p.update(1080, 2400, 0, 84, 0, 72, false);
        frame(p, 0, 84, 0, 72, "portrait gesture bars");
        overlap(p, 2400, 0, 0, "no keyboard");
        for (int ime : new int[]{24, 72, 160, 400, 810}) {
            p.update(1080, 2400, 0, 84, 0, 0, true);
            frame(p, 0, 84, 0, 72, "opening cannot remove navigation padding");
            overlap(p, 2400, ime, Math.max(0, ime - 72), "gesture padding counted once");
        }
        for (int ime : new int[]{810, 600, 400, 160, 0}) {
            // Includes onPrepare/onApply and closing visibility=false with animation=true.
            p.update(1080, 2400, 0, 0, 0, 300, true);
            frame(p, 0, 84, 0, 72, "closing animation keeps all padding");
            overlap(p, 2400, ime, Math.max(0, ime - 72), "closing uses current physical overlap");
        }
        p.update(1080, 2400, 0, 84, 0, 144, false);
        frame(p, 0, 84, 0, 144, "navigation mode can change when idle");
        overlap(p, 2400, 810, 666, "three-button navigation counted once");
        p.update(2400, 1080, 84, 48, 72, 0, true);
        frame(p, 84, 48, 72, 0, "rotation during IME accepts new cutout and side navigation");
        overlap(p, 1080, 440, 440, "landscape keyboard intersection");
        p.update(2400, 900, 84, 48, 72, 0, true);
        frame(p, 84, 48, 72, 0, "real window height change is accepted");
        overlap(p, 900, 440, 440, "resized window uses its actual height");
        p.update(2400, 900, 0, 0, 0, 0, true);
        frame(p, 84, 48, 72, 0, "rapid IME reversal cannot reset safe edges");
        p.update(2400, 900, 96, 64, 0, 48, false);
        frame(p, 96, 64, 0, 48, "idle caption/cutout changes update geometry");
        SystemBarInsets initiallyFocused = new SystemBarInsets();
        initiallyFocused.update(1080, 2400, 0, 84, 0, 72, true);
        frame(initiallyFocused, 0, 84, 0, 72, "first insets accepted with keyboard already visible");
        initiallyFocused.update(1080, 2400, 0, 84, 0, 0, true);
        frame(initiallyFocused, 0, 84, 0, 72, "initial focused frame remains stable");
        p.update(2400, 900, -1, -2, -3, -4, false);
        frame(p, 0, 0, 0, 0, "negative values cannot create negative padding");
        System.out.println(checks + " production system-bar/IME geometry checks passed; no Android rendering claims.");
    }
}
