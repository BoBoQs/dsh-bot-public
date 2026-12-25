package io.dsh.customui;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Insets;
import android.hardware.display.DisplayManager;
import android.view.Display;
import android.net.Uri;
import android.os.Build;
import android.os.BatteryManager;
import android.os.Bundle;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Base64;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewTreeObserver;
import android.view.WindowInsets;
import android.view.WindowInsetsAnimation;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;
import org.json.JSONObject;
import org.json.JSONArray;
import java.io.ByteArrayInputStream;
import java.io.OutputStream;
import java.util.Collections;
import java.util.List;
import java.util.HashSet;

/** A small owner of the Android window. All business UI stays in the local page. */
public final class MainActivity extends Activity {
    private static final String ORIGIN = "http://127.0.0.1:8765/";
    private static final String APP_VERSION = "17.4.366";
    private static final int PICK_FILE = 41, SAVE_FILE = 42;
    private static final int MAX_EXPORT_BYTES = 32 * 1024 * 1024;
    private FrameLayout root;
    private WebMessagePort imePort;
    private RefreshRateWebView web;
    private LinearLayout problem;
    private WindowInsets latestInsets;
    private boolean pageReady, evaluating, paused, destroyed, animating;
    private int generation;
    private long sequence, animationStart, animationDuration;
    private float animationFraction;
    private String pendingGeometry;
    private volatile String capabilities;
    private volatile String refreshInfo = "{}";
    private AlertDialog refreshDialog;
    private Runnable refreshDialogUpdate;
    private AdaptiveRefreshRate refreshRate;
    private AndroidWindowSurfaceRate windowSurfaceDriver;
    private WindowSurfaceFrameRate windowSurfaceRate;
    private boolean windowSurfaceUpdatePosted;
    private final Runnable windowSurfaceUpdate = () -> {
        windowSurfaceUpdatePosted = false;
        if (destroyed || paused || refreshRate == null) return;
        configureRefreshDisplay();
        recordRefreshTrace(windowSurfaceDriver.failed() ? "surface-request-failed" : "main-surface-ready");
        updateRefreshInfo(true);
    };
    private final RefreshRateTrace refreshTrace = new RefreshRateTrace();
    private long touchDowns, touchMoves, touchUps;
    private boolean refreshInteractionSeen;
    private Runnable refreshSampleEarly, refreshSampleLate;
    private final ViewTreeObserver.OnDrawListener refreshDrawListener = () -> {
        if (refreshRate != null) refreshRate.draw();
        if (windowSurfaceRate != null) windowSurfaceRate.onDraw();
    };
    private boolean resourcesReady;
    private DisplayManager displays;
    private final DisplayManager.DisplayListener displayListener = new DisplayManager.DisplayListener() {
        public void onDisplayAdded(int id) {}
        public void onDisplayRemoved(int id) {}
        public void onDisplayChanged(int id) {
            Display display = getDisplay();
            if (!destroyed && !paused && display != null && display.getDisplayId() == id) {
                configureRefreshDisplay(); recordRefreshTrace(refreshInteractionSeen ? "display-change" : "startup-display-change"); updateRefreshInfo(true);
            }
        }
    };
    private ValueCallback<Uri[]> fileCallback;
    private byte[] exportBytes;
    private AppUpdater updater;
    private UiUpdater uiUpdater;
    private final SystemBarInsets systemBarInsets = new SystemBarInsets();
    private final HashSet<WindowInsetsAnimation> imeAnimations = new HashSet<>();

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setDecorFitsSystemWindows(false);
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING);
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);
        getWindow().setStatusBarContrastEnforced(false);
        getWindow().setNavigationBarContrastEnforced(false);
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(234, 245, 249));
        web = new RefreshRateWebView(this);
        web.setBackgroundColor(Color.rgb(234, 245, 249));
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        configureAdaptiveRefreshRate();
        updater = new AppUpdater(this);
        uiUpdater = new UiUpdater(this, () -> { hideProblem(); web.loadUrl(ORIGIN); });
        configurePage();
        configureInsets();
        web.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> {
            if (!animating && (l != ol || t != ot || r != or || b != ob)) sendGeometry();
        });
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        }
        applyPersistentSystemBars();
        displays = (DisplayManager) getSystemService(DISPLAY_SERVICE);
        if (displays != null) displays.registerDisplayListener(displayListener, null);
        applyRefreshRate(true);
        uiUpdater.restore(() -> {
            if (destroyed) return;
            resourcesReady = true; web.loadUrl(initialUrl(getIntent()));
        });
        root.requestApplyInsets();
    }

    private void configurePage() {
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        // The page cleans its legacy keys; it does not save demo operation state.
        settings.setDomStorageEnabled(true);
        settings.setTextZoom(100);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setSaveFormData(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportMultipleWindows(false);
        CookieManager.getInstance().setAcceptCookie(false);
        try {
            JSONObject information = new JSONObject();
            information.put("protocol", 1); information.put("appVersion", APP_VERSION);
            information.put("windowPolicy", "overlay"); information.put("fullscreen", false);
            information.put("systemBars", "persistent"); information.put("systemBarInsets", "page");
            information.put("edgeToEdge", true);
            information.put("frontendInApk", true); information.put("appUpdate", true);
            information.put("workbenchMode", "standalone-demo");
            information.put("uiUpdateProtocol", 1); information.put("uiRollback", true);
            information.put("motionProtocol", MotionPolicy.PROTOCOL);
            information.put("androidApi", Build.VERSION.SDK_INT);
            android.content.pm.PackageInfo provider = WebView.getCurrentWebViewPackage();
            if (provider != null) {
                information.put("webViewPackage", provider.packageName);
                information.put("webViewVersion", provider.versionName);
            }
            capabilities = information.toString();
        } catch (Exception e) { capabilities = "{\"protocol\":1,\"appVersion\":\"17.4.124\",\"windowPolicy\":\"overlay\",\"fullscreen\":false,\"systemBars\":\"persistent\",\"systemBarInsets\":\"page\",\"edgeToEdge\":true,\"frontendInApk\":true,\"workbenchMode\":\"standalone-demo\",\"appUpdate\":true,\"uiUpdateProtocol\":1,\"motionProtocol\":1}"; }
        web.addJavascriptInterface(new HostBridge(), "DSHNative");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                if (!AssetRoute.matches(r.getUrl().toString(), r.getMethod(), r.isForMainFrame())) {
                    // The loopback origin names bundled resources only. Never fall through to Termux.
                    Uri uri = r.getUrl();
                    if ("127.0.0.1".equals(uri.getHost()) && uri.getPort() == 8765) {
                        return new WebResourceResponse("application/json", "UTF-8", 503, "Unavailable",
                            Collections.singletonMap("Cache-Control", "no-store"),
                            new ByteArrayInputStream("{\"error\":\"APK standalone mode\"}".getBytes(java.nio.charset.StandardCharsets.UTF_8)));
                    }
                    return null;
                }
                try {
                    return new WebResourceResponse("text/html", "UTF-8", 200, "OK",
                        Collections.singletonMap("Cache-Control", "no-store"), uiUpdater.page());
                } catch (Exception e) {
                    return new WebResourceResponse("text/plain", "UTF-8", 503, "Unavailable",
                        Collections.singletonMap("Cache-Control", "no-store"),
                        new ByteArrayInputStream("APK page unavailable".getBytes(java.nio.charset.StandardCharsets.UTF_8)));
                }
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if (isTrustedPage(r.getUrl().toString())) return false;
                String scheme = r.getUrl().getScheme();
                if (r.isForMainFrame() && ("https".equals(scheme) || "http".equals(scheme))) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); }
                    catch (Exception e) { toast("无法打开链接"); }
                }
                return true;
            }
            @Override public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) {
                pageReady = false; evaluating = false; pendingGeometry = null; generation++; closeImePort();
                hideProblem();
            }
            @Override public void onPageFinished(WebView v, String url) {
                if (!isTrustedPage(url) || problem != null) return;
                final int page = generation;
                v.evaluateJavascript("Boolean(window.__DSH_NATIVE_IME__ && window.__DSH_NATIVE_IME__.protocol === 1 && window.__DSH_NATIVE_IME__.systemBarInsets === 'page' && window.__DSH_APP_MENU__)", value -> {
                    if (destroyed || page != generation || problem != null) return;
                    if (!"true".equals(value)) {
                        if (uiUpdater.fallback()) { web.loadUrl(ORIGIN); return; }
                        showProblem("页面资源不完整", "请重新安装完整DSH自设UI APK，再点重试。");
                        return;
                    }
                    pageReady = true; setupImePort(); sendGeometry();
                });
            }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame() && uiUpdater.fallback()) { web.loadUrl(ORIGIN); return; }
                if (r.isForMainFrame()) showProblem("页面未能打开", "请重试或重新导入完整界面包。");
            }
            @Override public void onReceivedHttpError(WebView v, WebResourceRequest r, WebResourceResponse e) {
                if (r.isForMainFrame() && uiUpdater.fallback()) { web.loadUrl(ORIGIN); return; }
                if (r.isForMainFrame()) showProblem("页面资源不可用", "请重新安装完整DSH自设UI APK。");
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> callback,
                                                       FileChooserParams parameters) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                Intent choose = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                choose.addCategory(Intent.CATEGORY_OPENABLE);
                String[] accepts = parameters.getAcceptTypes();
                String type = accepts.length == 1 && accepts[0].contains("/") ? accepts[0] : "*/*";
                choose.setType(type);
                choose.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, parameters.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try { startActivityForResult(choose, PICK_FILE); }
                catch (Exception e) { fileCallback.onReceiveValue(null); fileCallback = null; toast("无法打开文件选择器"); }
                return true;
            }
        });
        web.setDownloadListener((url, agent, disposition, mime, length) -> {
            if (!pageReady || !url.startsWith("blob:" + ORIGIN.substring(0, ORIGIN.length()-1))) {
                toast("此下载暂不支持，请从原浏览器打开"); return;
            }
            String script = "(async()=>{try{const u=" + JSONObject.quote(url) + ";"
                + "const b=await (await fetch(u)).blob();if(b.size>33554432)throw Error('size');"
                + "let n='DSH-export'+({'application/json':'.json','application/zip':'.zip','text/plain':'.txt'}[b.type]||'');for(const a of document.querySelectorAll('a[download]'))"
                + "if(a.href===u){n=a.download||n;break;}"
                + "const encoded=await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(b);});"
                + "DSHNative.saveBlob(n,b.type||'application/octet-stream',String(encoded).split(',',2)[1]);"
                + "}catch(e){DSHNative.exportFailed();}})();";
            web.evaluateJavascript(script, null);
        });
    }

    private void configureInsets() {
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            latestInsets = insets;
            // The WebView draws behind transparent bars. Send stable safe edges
            // to the page's existing owner; never inset or resize the WebView.
            Insets bars = insets.getInsetsIgnoringVisibility(
                WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            Insets gestures = insets.getInsets(WindowInsets.Type.mandatorySystemGestures());
            View decor = getWindow().getDecorView();
            systemBarInsets.update(decor.getWidth(), decor.getHeight(),
                bars.left, bars.top, bars.right, Math.max(bars.bottom, gestures.bottom),
                animating || insets.isVisible(WindowInsets.Type.ime()));
            if (!animating) sendGeometry();
            // Opt out from the start: no second WebView IME viewport reduction.
            return WindowInsets.CONSUMED;
        });
        root.setWindowInsetsAnimationCallback(new WindowInsetsAnimation.Callback(
                WindowInsetsAnimation.Callback.DISPATCH_MODE_STOP) {
            @Override public void onPrepare(WindowInsetsAnimation animation) {
                if ((animation.getTypeMask() & WindowInsets.Type.ime()) == 0) return;
                imeAnimations.add(animation);
                animating = true; animationStart = SystemClock.elapsedRealtime();
                animationDuration = animation.getDurationMillis(); animationFraction = 0;
            }
            @Override public WindowInsets onProgress(WindowInsets insets,
                                                     List<WindowInsetsAnimation> animations) {
                latestInsets = insets;
                for (WindowInsetsAnimation a : animations) {
                    if ((a.getTypeMask() & WindowInsets.Type.ime()) != 0) {
                        animating = true; animationFraction = a.getInterpolatedFraction();
                        animationDuration = a.getDurationMillis();
                    }
                }
                sendGeometry();
                return WindowInsets.CONSUMED;
            }
            @Override public void onEnd(WindowInsetsAnimation animation) {
                if ((animation.getTypeMask() & WindowInsets.Type.ime()) == 0) return;
                imeAnimations.remove(animation); animating = !imeAnimations.isEmpty();
                if (!animating) {
                    animationFraction = 1;
                    WindowInsets finalInsets = root.getRootWindowInsets();
                    if (finalInsets != null) latestInsets = finalInsets;
                    root.requestApplyInsets();
                }
                sendGeometry();
            }
        });
    }

    private void sendGeometry() {
        if (destroyed || latestInsets == null || web.getWidth() <= 0 || web.getHeight() <= 0) return;
        try {
            WindowInsets insets = latestInsets;
            int[] position = new int[2]; web.getLocationInWindow(position);
            int windowHeight = getWindow().getDecorView().getHeight();
            int bottom = insets.getInsets(WindowInsets.Type.ime()).bottom;
            boolean visible = insets.isVisible(WindowInsets.Type.ime());
            JSONObject json = new JSONObject();
            json.put("protocol", 1); json.put("sequence", ++sequence);
            json.put("viewWidthPx", web.getWidth()); json.put("viewHeightPx", web.getHeight());
            json.put("windowHeightPx", windowHeight); json.put("viewTopPx", position[1]);
            json.put("imeBottomPx", bottom); json.put("visible", visible);
            json.put("overlapPx", InsetsGeometry.overlap(windowHeight, position[1], web.getHeight(), bottom));
            json.put("safeLeftPx", systemBarInsets.left()); json.put("safeTopPx", systemBarInsets.top());
            json.put("safeRightPx", systemBarInsets.right()); json.put("safeBottomPx", systemBarInsets.bottom());
            json.put("animating", animating);
            json.put("nativeTimeMs", SystemClock.elapsedRealtime());
            json.put("animationStartMs", animationStart); json.put("animationDurationMs", animationDuration);
            json.put("animationFraction", animationFraction);
            if (imePort != null && pageReady && !paused) {
                int overlap = InsetsGeometry.overlap(windowHeight, position[1], web.getHeight(), bottom);
                String fastMsg = sequence + "," + overlap + "," + overlap + "," + systemBarInsets.bottom()
                    + "," + (visible ? 1 : 0) + "," + (animating ? 1 : 0) + ","
                    + String.format(java.util.Locale.US, "%.4f", animationFraction) + ","
                    + web.getWidth() + "," + web.getHeight();
                try { imePort.postMessage(new WebMessage(fastMsg)); } catch (Exception ignored) {}
            }
            pendingGeometry = json.toString(); drainGeometry();
        } catch (Exception e) { /* No content or credentials are logged. */ }
    }

    private void drainGeometry() {
        if (!pageReady || evaluating || paused || pendingGeometry == null || destroyed) return;
        String value = pendingGeometry; pendingGeometry = null;
        final int page = generation; evaluating = true;
        web.evaluateJavascript("window.__DSH_NATIVE_IME__.update(" + value + ")", ignored -> {
            if (destroyed || page != generation) return;
            evaluating = false; drainGeometry();
        });
    }

    private void closeImePort() {
        try { if (imePort != null) imePort.close(); } catch (Exception ignored) {}
        imePort = null;
    }

    private void setupImePort() {
        closeImePort();
        try {
            WebMessagePort[] ch = web.createWebMessageChannel();
            imePort = ch[0];
            web.postWebMessage(new WebMessage("dsh-ime-port", new WebMessagePort[]{ ch[1] }), Uri.parse(ORIGIN));
        } catch (Exception ignored) {}
    }

    private boolean isTrustedPage(String value) {
        return AssetRoute.matches(value, "GET", true);
    }

    private final class HostBridge {
        @JavascriptInterface public String getMotionProfile() {
            return MotionPolicy.webProfile();
        }
        @JavascriptInterface public String getCapabilities() {
            try {
                JSONObject information = new JSONObject(capabilities);
                String selected = uiUpdater.version();
                information.put("uiVersion", selected == null ? APP_VERSION : selected);
                information.put("refreshRate", new JSONObject(refreshInfo));
                return information.toString();
            } catch (Exception e) { return capabilities; }
        }
        @JavascriptInterface public void openAppUpdate() {
            runOnUiThread(() -> {
                if (destroyed || paused || !pageReady || !isTrustedPage(web.getUrl())) return;
                if (uiUpdater.isBusy()) { toast("请先完成界面更新"); return; }
                updater.begin();
            });
        }
        @JavascriptInterface public void openUiUpdate() {
            runOnUiThread(() -> {
                if (destroyed || paused || !pageReady || !isTrustedPage(web.getUrl())) return;
                if (updater.isBusy()) { toast("请先完成APK更新"); return; }
                uiUpdater.begin();
            });
        }
        @JavascriptInterface public void openRefreshRateCheck() {
            runOnUiThread(() -> {
                if (destroyed || paused || !pageReady || !isTrustedPage(web.getUrl())) return;
                showRefreshRateCheck();
            });
        }
        @JavascriptInterface public void saveBlob(String name, String mime, String data) {
            if (data == null || data.length() > ((MAX_EXPORT_BYTES + 2L) / 3L) * 4L) {
                runOnUiThread(() -> toast("文件超过32MB，请用原浏览器导出")); return;
            }
            final byte[] bytes;
            try { bytes = Base64.decode(data, Base64.DEFAULT); }
            catch (Exception e) { return; }
            if (bytes.length > MAX_EXPORT_BYTES) return;
            runOnUiThread(() -> {
                if (!pageReady || !isTrustedPage(web.getUrl()) || destroyed) return;
                if (exportBytes != null) { toast("请先完成当前保存"); return; }
                String filename = name == null ? "DSH-export" : name.replaceAll("[\\\\/\\p{Cntrl}]", "_");
                if (filename.length() > 180) filename = filename.substring(0, 180);
                if (filename.trim().isEmpty()) filename = "DSH-export";
                exportBytes = bytes;
                Intent save = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                save.addCategory(Intent.CATEGORY_OPENABLE);
                save.setType(mime != null && mime.contains("/") ? mime : "application/octet-stream");
                save.putExtra(Intent.EXTRA_TITLE, filename);
                try { startActivityForResult(save, SAVE_FILE); }
                catch (Exception e) { exportBytes = null; toast("无法打开保存窗口"); }
            });
        }
        @JavascriptInterface public void exportFailed() {
            runOnUiThread(() -> toast("导出未完成，请重试或用原浏览器导出"));
        }
    }

    private void configureAdaptiveRefreshRate() {
        if (Build.VERSION.SDK_INT == 36 && "Xiaomi".equalsIgnoreCase(Build.MANUFACTURER)
                && "2211133C".equals(Build.MODEL)) {
            windowSurfaceDriver = new AndroidWindowSurfaceRate(getWindow().getDecorView(), () -> {
                if (!destroyed && !windowSurfaceUpdatePosted) {
                    windowSurfaceUpdatePosted = true; root.post(windowSurfaceUpdate);
                }
            });
            windowSurfaceRate = new WindowSurfaceFrameRate(windowSurfaceDriver);
        }
        if (Build.VERSION.SDK_INT >= 35) {
            getWindow().setFrameRateBoostOnTouchEnabled(true);
            getWindow().setFrameRatePowerSavingsBalanced(true);
        }
        refreshRate = new AdaptiveRefreshRate(new AdaptiveRefreshRate.Driver() {
            public long nowMs() { return SystemClock.uptimeMillis(); }
            public boolean applyHints(boolean active, boolean highCategory, float hz, int modeId, boolean balanced) {
                boolean changed = false;
                if (windowSurfaceRate != null) changed |= windowSurfaceRate.request(hz);
                boolean directSurface = windowSurfaceRate != null && windowSurfaceRate.ready();
                if (Build.VERSION.SDK_INT >= 35) {
                    // HIGH categories belong to the hardware ARR path. Classic mode switching
                    // also supplies an exact numeric render preference during motion.
                    // With a direct producer vote, numeric View votes would let the
                    // toolkit overwrite its compatibility/switching strategy. Keep
                    // View categories HIGH and put the exact rate on the real Surface.
                    float vote = highCategory || (directSurface && hz > 0) ? View.REQUESTED_FRAME_RATE_CATEGORY_HIGH
                        : hz > 0 ? hz : View.REQUESTED_FRAME_RATE_CATEGORY_DEFAULT;
                    // Chromium also calls this setter during onDraw. Keep the classic-mode
                    // host vote stable there; hardware ARR retains the provider's own hints.
                    changed |= web.setHostFrameRate(vote, !highCategory);
                    changed |= setViewRate(root, highCategory ? View.REQUESTED_FRAME_RATE_CATEGORY_DEFAULT : vote);
                    changed |= setViewRate(getWindow().getDecorView(), highCategory ? View.REQUESTED_FRAME_RATE_CATEGORY_DEFAULT : vote);
                    if (getWindow().isFrameRatePowerSavingsBalanced() != balanced) {
                        getWindow().setFrameRatePowerSavingsBalanced(balanced); changed = true;
                    }
                }
                WindowManager.LayoutParams attributes = getWindow().getAttributes();
                float windowHz = directSurface ? 0 : hz;
                int windowModeId = RefreshRatePolicy.windowModeId(Build.VERSION.SDK_INT, modeId, windowHz);
                if (attributes.preferredDisplayModeId != windowModeId || attributes.preferredRefreshRate != windowHz) {
                    attributes.preferredDisplayModeId = windowModeId; attributes.preferredRefreshRate = windowHz;
                    getWindow().setAttributes(attributes); changed = true;
                    if (windowSurfaceRate != null) windowSurfaceRate.windowHintsChanged();
                }
                if (changed) {
                    recordRefreshTrace(hz > 0 ? "request-high" : "request-default");
                    scheduleRefreshSamples(hz > 0);
                }
                return changed;
            }
            public void post(Runnable callback, long delayMs) { root.postDelayed(callback, delayMs); }
            public void cancel(Runnable callback) { root.removeCallbacks(callback); }
        });
        root.getViewTreeObserver().addOnDrawListener(refreshDrawListener);
        configureRefreshDisplay();
    }

    private static boolean setViewRate(View view, float rate) {
        if (view == null || RefreshRatePolicy.sameVote(view.getRequestedFrameRate(), rate)) return false;
        view.setRequestedFrameRate(rate); return true;
    }
    private static Object ratePreferenceValue(float rate) { return Float.isNaN(rate) ? "DEFAULT" : rate; }

    private float submittedRefreshHz() {
        return windowSurfaceRate != null && windowSurfaceRate.ready()
            ? windowSurfaceRate.submittedHz() : getWindow().getAttributes().preferredRefreshRate;
    }

    private void configureRefreshDisplay() {
        Display display = getDisplay();
        float highHz = 0;
        int highModeId = 0;
        boolean arr = false;
        if (display != null) {
            arr = Build.VERSION.SDK_INT >= 36 && display.hasArrSupport();
            Display.Mode current = display.getMode();
            Display.Mode[] modes = display.getSupportedModes();
            int[] ids = new int[modes.length], widths = new int[modes.length], heights = new int[modes.length];
            float[] rates = new float[modes.length];
            for (int i = 0; i < modes.length; i++) {
                ids[i] = modes[i].getModeId();
                widths[i] = modes[i].getPhysicalWidth(); heights[i] = modes[i].getPhysicalHeight();
                rates[i] = modes[i].getRefreshRate();
            }
            int selected = RefreshRatePolicy.highModeIndex(current.getPhysicalWidth(), current.getPhysicalHeight(),
                current.getModeId(), ids, widths, heights, rates);
            if (selected >= 0) { highHz = rates[selected]; highModeId = ids[selected]; }
        }
        refreshRate.configure(arr, highHz, highModeId);
    }

    private void applyRefreshRate(boolean active) {
        if (refreshRate != null) refreshRate.setActive(active);
        updateRefreshInfo(active);
    }

    @Override public boolean dispatchTouchEvent(MotionEvent event) {
        if (refreshRate != null && !paused) {
            noteRefreshInteraction();
            int action = event.getActionMasked();
            if (action == MotionEvent.ACTION_DOWN) touchDowns++;
            if (action == MotionEvent.ACTION_MOVE) touchMoves++;
            if (action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_CANCEL) touchUps++;
            if (action == MotionEvent.ACTION_DOWN || action == MotionEvent.ACTION_POINTER_DOWN
                    || action == MotionEvent.ACTION_MOVE || action == MotionEvent.ACTION_POINTER_UP)
                refreshRate.touch(true);
            else if (action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_CANCEL) refreshRate.touch(false);
            if (action == MotionEvent.ACTION_DOWN) recordRefreshTrace("touch-down");
            if (action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_CANCEL) recordRefreshTrace("touch-end");
        }
        return super.dispatchTouchEvent(event);
    }
    @Override public boolean dispatchKeyEvent(KeyEvent event) {
        if (refreshRate != null && !paused && event.getAction() == KeyEvent.ACTION_DOWN) { noteRefreshInteraction(); refreshRate.interact(); }
        return super.dispatchKeyEvent(event);
    }
    @Override public boolean dispatchGenericMotionEvent(MotionEvent event) {
        if (refreshRate != null && !paused && event.getActionMasked() == MotionEvent.ACTION_SCROLL) { noteRefreshInteraction(); refreshRate.interact(); }
        return super.dispatchGenericMotionEvent(event);
    }

    private void noteRefreshInteraction() {
        if (refreshInteractionSeen) return;
        refreshInteractionSeen = true;
        // A first gesture may start inside the launch boost after its samples have fired.
        if (submittedRefreshHz() > 60.5f) scheduleRefreshSamples(true);
    }

    private void recordRefreshTrace(String reason) {
        if (destroyed) return;
        Display display = getDisplay();
        if (display == null) return;
        WindowManager.LayoutParams attributes = getWindow().getAttributes();
        Display.Mode mode = display.getMode();
        refreshTrace.add(new RefreshRateTrace.Sample(SystemClock.elapsedRealtime(), reason,
            submittedRefreshHz(), attributes.preferredDisplayModeId,
            Build.VERSION.SDK_INT >= 35 ? web.getRequestedFrameRate() : 0,
            display.getRefreshRate(), mode.getRefreshRate(), mode.getModeId(),
            hasWindowFocus() && !paused, Build.VERSION.SDK_INT >= 35 && getWindow().isFrameRatePowerSavingsBalanced()));
    }

    private void scheduleRefreshSamples(boolean motion) {
        cancelRefreshSamples();
        if (!motion || paused || destroyed) return;
        refreshSampleEarly = () -> { refreshSampleEarly = null; sampleMotionRefresh(); };
        refreshSampleLate = () -> { refreshSampleLate = null; sampleMotionRefresh(); };
        // Two real display reads per request transition, never per draw or during idle.
        root.postDelayed(refreshSampleEarly, 250);
        root.postDelayed(refreshSampleLate, 1000);
    }
    private void sampleMotionRefresh() {
        if (destroyed || paused || !hasWindowFocus()
                || submittedRefreshHz() <= 60.5f) return;
        recordRefreshTrace(refreshInteractionSeen ? "motion-sample" : "startup-sample"); updateRefreshInfo(true);
    }
    private void cancelRefreshSamples() {
        if (refreshSampleEarly != null && root != null) root.removeCallbacks(refreshSampleEarly);
        if (refreshSampleLate != null && root != null) root.removeCallbacks(refreshSampleLate);
        refreshSampleEarly = refreshSampleLate = null;
    }

    private void updateRefreshInfo(boolean active) {
        try {
            Display display = getDisplay();
            WindowManager.LayoutParams attributes = getWindow().getAttributes();
            JSONObject info = new JSONObject();
            info.put("appVersion", APP_VERSION); info.put("androidApi", Build.VERSION.SDK_INT);
            info.put("device", Build.MANUFACTURER + " " + Build.MODEL);
            info.put("targetHz", RefreshRatePolicy.TARGET_HZ);
            info.put("requestedHz", submittedRefreshHz());
            info.put("windowRequestedHz", attributes.preferredRefreshRate);
            info.put("mainSurfaceReady", windowSurfaceRate != null && windowSurfaceRate.ready());
            info.put("mainSurfaceRequestedHz", windowSurfaceRate == null ? 0 : windowSurfaceRate.submittedHz());
            info.put("mainSurfaceSubmissions", windowSurfaceDriver == null ? 0 : windowSurfaceDriver.submissions());
            info.put("mainSurfaceError", windowSurfaceDriver == null ? "" : windowSurfaceDriver.error());
            info.put("requestedModeId", attributes.preferredDisplayModeId);
            info.put("windowRequestPath", windowSurfaceRate != null && windowSurfaceRate.ready() ? "main-window-surface-at-least-always"
                : refreshRate != null && refreshRate.usesNativeArr() ? "native-arr-view-vote"
                : Build.VERSION.SDK_INT >= 34 ? "window-surface-frame-rate" : "legacy-display-mode");
            info.put("active", active); info.put("viewVote", Build.VERSION.SDK_INT >= 35);
            info.put("strategy", "adaptive");
            info.put("adaptivePath", refreshRate != null && refreshRate.usesNativeArr() ? "native-arr" : "compatible-burst");
            info.put("hardwareArrSupported", Build.VERSION.SDK_INT >= 36 && display != null ? display.hasArrSupport() : JSONObject.NULL);
            info.put("interactionBoost", refreshRate != null && refreshRate.isBoosted());
            info.put("availableHighHz", refreshRate == null ? 0 : refreshRate.highHz());
            info.put("viewPreference", Build.VERSION.SDK_INT >= 35 ? ratePreferenceValue(web.getRequestedFrameRate()) : "unavailable");
            info.put("hostViewVoteEnforced", Build.VERSION.SDK_INT >= 35 && web.isHostVoteEnforced());
            info.put("providerFrameRatePreference", ratePreferenceValue(web.lastProviderVote()));
            info.put("providerFrameRateWrites", web.providerWrites());
            info.put("providerFrameRateOverridesPrevented", web.overridesPrevented());
            JSONObject hostInfo = new JSONObject(capabilities == null ? "{}" : capabilities);
            info.put("webViewPackage", hostInfo.optString("webViewPackage"));
            info.put("webViewVersion", hostInfo.optString("webViewVersion"));
            info.put("appWindowFocused", hasWindowFocus());
            info.put("touchDownEvents", touchDowns); info.put("touchMoveEvents", touchMoves); info.put("touchEndEvents", touchUps);
            info.put("motionSampleCount", refreshTrace.motionSamples());
            info.put("motionPeakDisplayHz", refreshTrace.peakDisplayHz()); info.put("motionPeakModeHz", refreshTrace.peakModeHz());
            info.put("motionSampleScope", "main window focused with high request after input, since last resume; excludes startup and diagnostic popup");
            JSONArray trace = new JSONArray();
            for (RefreshRateTrace.Sample sample : refreshTrace.snapshot()) {
                JSONObject entry = new JSONObject();
                entry.put("timeMs", sample.timeMs); entry.put("event", sample.reason);
                entry.put("requestedHz", sample.requestedHz); entry.put("requestedModeId", sample.requestedModeId);
                entry.put("viewPreference", ratePreferenceValue(sample.viewHz)); entry.put("displayHz", sample.displayHz);
                entry.put("modeHz", sample.modeHz); entry.put("actualModeId", sample.actualModeId);
                entry.put("mainWindowFocused", sample.focused); entry.put("balancedPowerSavings", sample.balanced);
                trace.put(entry);
            }
            info.put("recentTrace", trace);
            info.put("touchBoost", Build.VERSION.SDK_INT >= 35);
            info.put("balancedPowerSavings", Build.VERSION.SDK_INT >= 35 && getWindow().isFrameRatePowerSavingsBalanced());
            JSONArray modes = new JSONArray();
            if (display != null) {
                Display.Mode current = display.getMode();
                info.put("displayHz", display.getRefreshRate());
                info.put("modeHz", current.getRefreshRate());
                info.put("currentModeId", current.getModeId());
                info.put("widthPx", current.getPhysicalWidth()); info.put("heightPx", current.getPhysicalHeight());
                for (Display.Mode mode : display.getSupportedModes()) {
                    JSONObject entry = new JSONObject(); entry.put("id", mode.getModeId());
                    entry.put("widthPx", mode.getPhysicalWidth()); entry.put("heightPx", mode.getPhysicalHeight());
                    entry.put("hz", mode.getRefreshRate()); modes.put(entry);
                }
            }
            info.put("supportedModes", modes);
            PowerManager power = (PowerManager) getSystemService(POWER_SERVICE);
            if (power != null) { info.put("powerSaveMode", power.isPowerSaveMode()); info.put("thermalStatus", power.getCurrentThermalStatus()); }
            Intent battery = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            if (battery != null) {
                int level = battery.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
                int scale = battery.getIntExtra(BatteryManager.EXTRA_SCALE, -1);
                int temperature = battery.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, Integer.MIN_VALUE);
                info.put("batteryPercent", level >= 0 && scale > 0 ? 100d * level / scale : JSONObject.NULL);
                info.put("batteryTemperatureC", temperature != Integer.MIN_VALUE ? temperature / 10d : JSONObject.NULL);
                info.put("batteryPlugged", battery.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0);
            }
            info.put("sampleTimeMs", SystemClock.elapsedRealtime());
            info.put("units", "Hz; display rate is not measured app FPS"); refreshInfo = info.toString();
        } catch (Exception ignored) {}
    }

    private String refreshRateMessage() {
        try {
            JSONObject info = new JSONObject(refreshInfo);
            java.util.TreeSet<Float> rates = new java.util.TreeSet<>();
            JSONArray modes = info.optJSONArray("supportedModes");
            for (int i = 0; modes != null && i < modes.length(); i++) {
                JSONObject mode = modes.getJSONObject(i);
                if (mode.optInt("widthPx") == info.optInt("widthPx") && mode.optInt("heightPx") == info.optInt("heightPx"))
                    rates.add((float) mode.getDouble("hz"));
            }
            StringBuilder available = new StringBuilder();
            for (Float rate : rates) { if (available.length() > 0) available.append(" / "); available.append(formatHz(rate)); }
            String path = "native-arr".equals(info.optString("adaptivePath")) ? "系统自适应" : "交互／重绘自适应";
            String request = info.optDouble("requestedHz") > 0 ? formatHz(info.optDouble("requestedHz")) + " Hz（临时）" : "跟随系统";
            String modeRequest = info.optInt("requestedModeId") > 0 ? "临时高刷模式"
                : info.optDouble("requestedHz") > 0 ? "由窗口帧率选择" : "跟随系统";
            String motionEvidence = info.optInt("motionSampleCount") == 0 ? "尚无有效操作采样"
                : "最高屏幕 " + formatHz(info.optDouble("motionPeakDisplayHz")) + " Hz／模式 "
                    + formatHz(info.optDouble("motionPeakModeHz")) + " Hz（" + info.optInt("motionSampleCount") + "次）";
            return "策略：" + path + "\n窗口请求：" + request + "\n模式请求：" + modeRequest + "\n采样屏幕："
                + (info.has("displayHz") ? formatHz(info.getDouble("displayHz")) + " Hz" : "暂不可读")
                + "\n显示模式：" + (info.has("modeHz") ? formatHz(info.getDouble("modeHz")) + " Hz" : "暂不可读")
                + "\n可用刷新率：" + (available.length() == 0 ? "暂不可读" : available + " Hz")
                + "\n省电模式：" + (info.optBoolean("powerSaveMode") ? "开启" : "关闭")
                + "\n主界面操作采样：" + motionEvidence
                + "\n\n操作样本取自主界面高刷请求期间，弹窗不计。静止后请求释放；显示Hz不等于动画FPS。";
        } catch (Exception ignored) { return "暂时无法读取刷新率，请关闭后重试。"; }
    }

    private static String formatHz(double rate) { return String.format(java.util.Locale.ROOT, "%.1f", rate); }

    private void showRefreshRateCheck() {
        if (refreshDialog != null && refreshDialog.isShowing()) return;
        applyRefreshRate(true);
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle("刷新率检查").setMessage(refreshRateMessage())
            .setPositiveButton("关闭", null)
            .setNeutralButton("复制诊断", (d, which) -> {
                updateRefreshInfo(!paused);
                ClipboardManager clipboard = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                if (clipboard != null) { clipboard.setPrimaryClip(ClipData.newPlainText("DSH刷新率", refreshInfo)); toast("诊断已复制"); }
            })
            .setNegativeButton("显示设置", (d, which) -> {
                try { startActivity(new Intent(android.provider.Settings.ACTION_DISPLAY_SETTINGS)); }
                catch (Exception e) { toast("请在系统设置中打开显示设置"); }
            }).create();
        refreshDialog = dialog;
        dialog.setOnDismissListener(d -> {
            if (refreshDialog == dialog) { cancelRefreshDialogUpdate(); refreshDialog = null; }
        });
        dialog.show();
        // A static diagnostic must not pin the screen to 120Hz or to a display mode.
        WindowManager.LayoutParams dialogAttributes = dialog.getWindow().getAttributes();
        dialogAttributes.preferredDisplayModeId = 0;
        dialogAttributes.preferredRefreshRate = 0;
        dialog.getWindow().setAttributes(dialogAttributes);
        if (Build.VERSION.SDK_INT >= 35) {
            dialog.getWindow().setFrameRateBoostOnTouchEnabled(true);
            dialog.getWindow().setFrameRatePowerSavingsBalanced(true);
            setViewRate(dialog.getWindow().getDecorView(), View.REQUESTED_FRAME_RATE_CATEGORY_DEFAULT);
        }
        refreshDialogUpdate = () -> {
            refreshDialogUpdate = null;
            if (destroyed || paused || refreshDialog != dialog || !dialog.isShowing()) return;
            updateRefreshInfo(true); dialog.setMessage(refreshRateMessage());
        };
        root.postDelayed(refreshDialogUpdate, 1000);
    }

    private void cancelRefreshDialogUpdate() {
        if (refreshDialogUpdate != null && root != null) root.removeCallbacks(refreshDialogUpdate);
        refreshDialogUpdate = null;
    }

    private void dismissRefreshRateCheck() {
        cancelRefreshDialogUpdate();
        if (refreshDialog != null) refreshDialog.dismiss();
        refreshDialog = null;
    }

    private void applyPersistentSystemBars() {
        WindowInsetsController controller = getWindow().getInsetsController();
        if (controller == null) return;
        controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_DEFAULT);
        int light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
            | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
        controller.setSystemBarsAppearance(light, light);
        controller.show(WindowInsets.Type.systemBars());
    }

    private String initialUrl(Intent intent) {
        return intent != null && "io.dsh.customui.KEYBOARD".equals(intent.getAction())
            ? ORIGIN + "#keyboard-debug" : ORIGIN;
    }
    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent); setIntent(intent);
        if ("io.dsh.customui.REFRESH".equals(intent.getAction())
                || "io.dsh.customui.KEYBOARD".equals(intent.getAction())) {
            if (resourcesReady) { hideProblem(); web.loadUrl(initialUrl(intent)); }
        }
    }

    private void handleBack() {
        if (pageReady) {
            final int page = generation;
            web.evaluateJavascript("Boolean(window.__DSH_APP_MENU__ && window.__DSH_APP_MENU__.close())", value -> {
                if (!destroyed && page == generation && !"true".equals(value)) handleBackDefault();
            });
        } else handleBackDefault();
    }
    private void handleBackDefault() {
        if (latestInsets != null && latestInsets.isVisible(WindowInsets.Type.ime())) {
            WindowInsetsController controller = web.getWindowInsetsController();
            if (controller != null) controller.hide(WindowInsets.Type.ime());
            return;
        }
        moveTaskToBack(true);
    }
    @Override public void onBackPressed() { handleBack(); }
    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused && root != null && !paused) { applyPersistentSystemBars(); applyRefreshRate(true); root.requestApplyInsets(); }
    }
    @Override public void onConfigurationChanged(Configuration configuration) {
        super.onConfigurationChanged(configuration);
        if (refreshRate != null) configureRefreshDisplay();
        applyPersistentSystemBars(); if (!paused) applyRefreshRate(true); root.requestApplyInsets();
    }
    @Override public void onResume() {
        super.onResume(); paused = false;
        refreshTrace.clear(); touchDowns = touchMoves = touchUps = 0;
        if (web != null) web.resetFrameRateEvidence();
        refreshInteractionSeen = false;
        if (web != null) { configureRefreshDisplay(); web.resumeTimers(); web.onResume(); applyRefreshRate(true); applyPersistentSystemBars(); root.requestApplyInsets(); drainGeometry(); }
        if (uiUpdater != null) uiUpdater.onResume();
        if (updater != null) {
            updater.onResume();
        }
    }
    @Override public void onPause() {
        paused = true;
        dismissRefreshRateCheck();
        cancelRefreshSamples();
        if (uiUpdater != null) uiUpdater.onPause();
        if (updater != null) updater.onPause();
        if (web != null) { applyRefreshRate(false); web.onPause(); web.pauseTimers(); }
        super.onPause();
    }
    @Override public void onDestroy() {
        destroyed = true; generation++; pendingGeometry = null; exportBytes = null;
        dismissRefreshRateCheck();
        cancelRefreshSamples();
        if (refreshRate != null) refreshRate.close();
        if (windowSurfaceRate != null) windowSurfaceRate.close();
        if (root != null) root.removeCallbacks(windowSurfaceUpdate);
        if (root != null && root.getViewTreeObserver().isAlive()) root.getViewTreeObserver().removeOnDrawListener(refreshDrawListener);
        if (displays != null) displays.unregisterDisplayListener(displayListener);
        if (updater != null) updater.onDestroy();
        if (uiUpdater != null) uiUpdater.onDestroy();
        if (fileCallback != null) { fileCallback.onReceiveValue(null); fileCallback = null; }
        if (web != null) { root.removeView(web); web.removeJavascriptInterface("DSHNative"); web.destroy(); }
        super.onDestroy();
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (updater != null && updater.result(request, result, data)) return;
        if (uiUpdater != null && uiUpdater.result(request, result, data)) return;
        if (request == PICK_FILE && fileCallback != null) {
            Uri[] selected = null;
            if (result == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    selected = new Uri[data.getClipData().getItemCount()];
                    for (int i=0; i<selected.length; i++) selected[i] = data.getClipData().getItemAt(i).getUri();
                } else if (data.getData() != null) selected = new Uri[]{data.getData()};
            }
            fileCallback.onReceiveValue(selected); fileCallback = null;
        } else if (request == SAVE_FILE) {
            byte[] bytes = exportBytes; exportBytes = null;
            if (result != RESULT_OK || data == null || data.getData() == null || bytes == null) return;
            Uri destination = data.getData();
            new Thread(() -> {
                try (OutputStream output = getContentResolver().openOutputStream(destination, "w")) {
                    if (output == null) throw new IllegalStateException();
                    output.write(bytes);
                    runOnUiThread(() -> toast("已保存"));
                } catch (Exception e) { runOnUiThread(() -> toast("保存未完成，请重试")); }
            }, "dsh-export").start();
        }
    }

    private void showProblem(String title, String description) {
        pageReady = false;
        hideProblem();
        problem = new LinearLayout(this);
        problem.setOrientation(LinearLayout.VERTICAL); problem.setGravity(Gravity.CENTER);
        problem.setPadding(48, 48, 48, 48); problem.setBackgroundColor(Color.rgb(234, 245, 249));
        TextView heading = new TextView(this); heading.setText(title); heading.setTextSize(24);
        heading.setTextColor(Color.rgb(43, 67, 77)); problem.addView(heading);
        TextView body = new TextView(this); body.setText(description); body.setTextSize(15);
        body.setGravity(Gravity.CENTER); body.setPadding(0, 24, 0, 24); problem.addView(body);
        Button retry = new Button(this); retry.setText("重试");
        retry.setOnClickListener(v -> { hideProblem(); web.loadUrl(initialUrl(getIntent())); }); problem.addView(retry);

        root.addView(problem, new FrameLayout.LayoutParams(-1, -1));
    }
    private void hideProblem() {
        if (problem != null) { root.removeView(problem); problem = null; }
    }
    private void toast(String message) { if (!destroyed) Toast.makeText(this, message, Toast.LENGTH_SHORT).show(); }
}
