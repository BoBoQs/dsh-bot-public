package android.webkit;
import android.content.Context;
/** Stores platform setter calls only. It cannot model display selection or rendering. */
public class WebView {
    private float frameRate = Float.NaN;
    private int writes;
    public WebView(Context context) { setRequestedFrameRate(-4f); }
    public float getRequestedFrameRate() { return frameRate; }
    public void setRequestedFrameRate(float rate) { frameRate = rate; writes++; }
    public int platformWrites() { return writes; }
}
