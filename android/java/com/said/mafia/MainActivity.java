package com.said.mafia;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.text.InputType;
import android.util.Log;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

public final class MainActivity extends Activity {
    private static final String TAG = "MafiaHost";
    private static final int PORT = 8787;
    private static final String HOST_URL = "http://127.0.0.1:" + PORT + "/?host=1&app=1";
    /** فتح شاشة إنشاء غرفة جديدة مع تجاهل أي لعبة محفوظة من جلسة سابقة. */
    private static final String HOST_URL_FRESH = HOST_URL + "&fresh=1";
    private static final int REQ_QR_SCAN = 4101;
    private static final int REQ_CAMERA = 4102;
    private static final int REQ_FILE_CHOOSER = 4103;
    private static final int REQ_NOTIFICATIONS = 4104;
    private static final int BG = 0xFF0B090A;
    private static final int PANEL = 0xFF151011;
    private static final int CREAM = 0xFFF3E9D2;
    private static final int MUTED = 0xFFB9A99B;
    private static final int BURGUNDY = 0xFFA32336;
    private static final int GOLD = 0xFFD99B4E;
    private static final String PREFS = "said-mafia:native";
    private static final String PREF_JOIN_URL = "joinUrl";

    private enum Mode { PORTAL, HOST, GUEST }

    private WebView webView;
    private volatile boolean destroyed;
    private Mode mode = Mode.PORTAL;
    private String lastWebUrl = HOST_URL;
    private Uri allowedBase = Uri.parse(HOST_URL);
    private boolean hostStarting;
    /** هل نفتح شاشة إنشاء غرفة جديدة (وليس استئناف غرفة تعمل في الخلفية)؟ */
    private boolean freshHost;
    /** شاشة المضيف الحالية كما يبلّغها الويب: create / lobby / game */
    private volatile String hostStage = "create";
    private ValueCallback<Uri[]> fileChooserCallback;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final BroadcastReceiver roomStoppedReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (mode == Mode.HOST) {
                hostStarting = false;
                showPortal();
            }
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        getWindow().getDecorView().setBackgroundColor(BG);
        if (RoomService.wasRoomActive(this) || RoomService.isActive()) {
            openHost(false);
        } else {
            showPortal();
        }
    }

    @Override
    protected void onStart() {
        super.onStart();
        IntentFilter filter = new IntentFilter(RoomService.ACTION_ROOM_STOPPED);
        if (Build.VERSION.SDK_INT >= 33) {
            registerReceiver(roomStoppedReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            registerReceiver(roomStoppedReceiver, filter);
        }
    }

    @Override
    protected void onStop() {
        try {
            unregisterReceiver(roomStoppedReceiver);
        } catch (Exception ignored) {
        }
        super.onStop();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (mode == Mode.HOST && hostStarting == false && RoomService.getState() == RoomService.STATE_IDLE) {
            showPortal();
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (RoomService.isActive() && mode != Mode.HOST) {
            openHost(false);
        }
    }

    // ---------------------------------------------------------------- portal

    private void showPortal() {
        mode = Mode.PORTAL;
        hostStarting = false;
        hostStage = "create";
        destroyWebView();

        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setBackgroundColor(Color.TRANSPARENT);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(Color.TRANSPARENT);
        root.setPadding(dp(30), dp(44), dp(30), dp(28));

        TextView mark = new TextView(this);
        mark.setText("\u2660\uFE0E");
        mark.setTextColor(GOLD);
        mark.setTextSize(30);
        mark.setGravity(Gravity.CENTER);
        root.addView(mark);

        TextView title = new TextView(this);
        title.setText("صيد المافيا");
        title.setTextColor(CREAM);
        title.setTextSize(40);
        title.setTypeface(Typeface.create("serif", Typeface.BOLD));
        title.setGravity(Gravity.CENTER);
        title.setShadowLayer(dp(8), 0, dp(2), 0xCC000000);
        root.addView(title, margin(0, 4, 0, 8));

        TextView subtitle = new TextView(this);
        subtitle.setText("لعبة مافيا جماعية على شبكة محلية");
        subtitle.setTextColor(CREAM);
        subtitle.setTextSize(14);
        subtitle.setGravity(Gravity.CENTER);
        subtitle.setShadowLayer(dp(6), 0, dp(1), 0xCC000000);
        root.addView(subtitle, margin(0, 0, 0, 38));

        Button create = new Button(this);
        create.setText("إنشاء غرفة");
        create.setTextColor(CREAM);
        create.setTextSize(17);
        create.setTypeface(Typeface.DEFAULT_BOLD);
        create.setAllCaps(false);
        create.setBackground(rounded(BURGUNDY, 0, 0, 16));
        create.setOnClickListener((v) -> openHost(true));
        root.addView(create, buttonParams());

        Button join = new Button(this);
        join.setText("الانضمام إلى غرفة");
        join.setTextColor(CREAM);
        join.setTextSize(17);
        join.setAllCaps(false);
        join.setBackground(rounded(PANEL, GOLD, 1, 16));
        join.setOnClickListener((v) -> showJoinPanel());
        root.addView(join, margin(0, 14, 0, 0));

        TextView foot = new TextView(this);
        foot.setText("بدون إنترنت · على نفس شبكة Wi-Fi أو نقطة الاتصال");
        foot.setTextColor(CREAM);
        foot.setTextSize(12);
        foot.setGravity(Gravity.CENTER);
        foot.setShadowLayer(dp(6), 0, dp(1), 0xCC000000);
        root.addView(foot, margin(0, 32, 0, 0));

        scroll.addView(root, new ScrollView.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        setContentView(withHero(scroll));
    }

    /** يضع الصورة الأصلية لشاشة الدخول خلف المحتوى مع تظليل متدرّج. */
    private FrameLayout withHero(View content) {
        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(BG);

        ImageView hero = new ImageView(this);
        hero.setImageResource(R.drawable.hero_portrait);
        hero.setScaleType(ImageView.ScaleType.CENTER_CROP);
        hero.setContentDescription("صيد المافيا");
        frame.addView(hero, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        View scrim = new View(this);
        GradientDrawable shade = new GradientDrawable(
            GradientDrawable.Orientation.TOP_BOTTOM,
            new int[] { 0x990B090A, 0xB80B090A, 0xFF0B090A });
        scrim.setBackground(shade);
        frame.addView(scrim, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        frame.addView(content, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        applySystemBarInsets(frame);
        return frame;
    }

    private void showJoinPanel() {
        mode = Mode.PORTAL;
        destroyWebView();

        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(Color.TRANSPARENT);
        scroll.setFillViewport(true);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(Color.TRANSPARENT);
        root.setPadding(dp(30), dp(48), dp(30), dp(28));
        scroll.addView(root, new ScrollView.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        TextView title = new TextView(this);
        title.setText("الانضمام إلى غرفة");
        title.setTextColor(CREAM);
        title.setTextSize(28);
        title.setTypeface(Typeface.create("serif", Typeface.BOLD));
        title.setGravity(Gravity.CENTER);
        root.addView(title);

        TextView hint = new TextView(this);
        hint.setText("امسح رمز QR الظاهر على جهاز المضيف، أو أدخل رابط الغرفة يدوياً.");
        hint.setTextColor(MUTED);
        hint.setTextSize(14);
        hint.setGravity(Gravity.CENTER);
        root.addView(hint, margin(0, 10, 0, 26));

        Button scan = new Button(this);
        scan.setText("مسح رمز QR");
        scan.setTextColor(GOLD);
        scan.setTextSize(16);
        scan.setTypeface(Typeface.DEFAULT_BOLD);
        scan.setAllCaps(false);
        scan.setBackground(rounded(PANEL, GOLD, 1, 14));
        scan.setOnClickListener((v) -> requestQrScan());
        root.addView(scan, buttonParams());

        TextView or = new TextView(this);
        or.setText("أو أدخل الرابط يدوياً");
        or.setTextColor(MUTED);
        or.setTextSize(12);
        or.setGravity(Gravity.CENTER);
        root.addView(or, margin(0, 20, 0, 12));

        String saved = prefs().getString(PREF_JOIN_URL, "");
        EditText input = new EditText(this);
        input.setHint("192.168.1.10:8787");
        input.setHintTextColor(0xFF6F6259);
        input.setTextColor(CREAM);
        input.setTextSize(16);
        input.setSingleLine(true);
        input.setGravity(Gravity.CENTER);
        input.setTextDirection(View.TEXT_DIRECTION_LTR);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setImeOptions(EditorInfo.IME_ACTION_GO);
        input.setBackground(rounded(PANEL, 0xFF3A2E28, 1, 12));
        input.setPadding(dp(14), dp(12), dp(14), dp(12));
        if (!saved.isEmpty()) input.setText(saved);
        root.addView(input, new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        TextView error = new TextView(this);
        error.setTextColor(0xFFF0A19A);
        error.setTextSize(13);
        error.setGravity(Gravity.CENTER);
        error.setVisibility(View.GONE);
        root.addView(error, margin(0, 10, 0, 0));

        Button enter = new Button(this);
        enter.setText("دخول الغرفة");
        enter.setTextColor(CREAM);
        enter.setTextSize(17);
        enter.setTypeface(Typeface.DEFAULT_BOLD);
        enter.setAllCaps(false);
        enter.setBackground(rounded(BURGUNDY, 0, 0, 16));
        root.addView(enter, margin(0, 22, 0, 0));

        Button back = new Button(this);
        back.setText("رجوع");
        back.setTextColor(MUTED);
        back.setTextSize(15);
        back.setAllCaps(false);
        back.setBackgroundColor(Color.TRANSPARENT);
        back.setOnClickListener((v) -> showPortal());
        root.addView(back, margin(0, 8, 0, 0));

        View.OnClickListener submit = (v) -> {
            String normalized = normalizeUrl(input.getText().toString());
            if (normalized == null) {
                error.setText("رابط غير صالح. مثال: 192.168.1.10:8787");
                error.setVisibility(View.VISIBLE);
                return;
            }
            error.setVisibility(View.GONE);
            prefs().edit().putString(PREF_JOIN_URL, normalized).apply();
            openGuest(normalized);
        };
        enter.setOnClickListener(submit);
        input.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_GO) {
                submit.onClick(v);
                return true;
            }
            return false;
        });

        setContentView(withHero(scroll));
        input.requestFocus();
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
    }

    // ---------------------------------------------------------------- QR join

    private void requestQrScan() {
        if (hasCameraPermission()) {
            openQrScanner();
            return;
        }
        requestPermissions(new String[] { Manifest.permission.CAMERA }, REQ_CAMERA);
    }

    private boolean hasCameraPermission() {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.M
            || checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
    }

    private void openQrScanner() {
        try {
            startActivityForResult(new Intent(this, QrScannerActivity.class), REQ_QR_SCAN);
        } catch (Exception e) {
            Log.w(TAG, "could not open QR scanner", e);
            Toast.makeText(this, "تعذّر تشغيل ماسح رمز QR على هذا الجهاز.", Toast.LENGTH_LONG).show();
        }
    }

    private void showCameraPermissionHelp() {
        new AlertDialog.Builder(this)
            .setTitle("إذن الكاميرا مطلوب")
            .setMessage("لا يمكن مسح رمز QR بدون السماح بالكاميرا. يمكنك تفعيل الإذن من إعدادات التطبيق.")
            .setPositiveButton("الإعدادات", (dialog, which) -> {
                try {
                    startActivity(new Intent(
                        Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.parse("package:" + getPackageName())));
                } catch (Exception ignored) {
                }
            })
            .setNegativeButton("إلغاء", null)
            .show();
    }

    @Override
    public void onRequestPermissionsResult(
        int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_NOTIFICATIONS) return;
        if (requestCode != REQ_CAMERA) return;
        if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
            openQrScanner();
        } else {
            showCameraPermissionHelp();
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_FILE_CHOOSER) {
            Uri[] results = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    int count = data.getClipData().getItemCount();
                    results = new Uri[count];
                    for (int i = 0; i < count; i += 1) {
                        results[i] = data.getClipData().getItemAt(i).getUri();
                    }
                } else if (data.getData() != null) {
                    results = new Uri[] { data.getData() };
                }
            }
            if (fileChooserCallback != null) {
                ValueCallback<Uri[]> callback = fileChooserCallback;
                fileChooserCallback = null;
                callback.onReceiveValue(results);
            }
            return;
        }
        if (requestCode != REQ_QR_SCAN || resultCode != RESULT_OK || data == null) return;
        String raw = data.getStringExtra(QrScannerActivity.EXTRA_RESULT);
        String normalized = normalizeUrl(raw);
        if (normalized == null) {
            Toast.makeText(this, "رمز QR لا يحتوي رابط غرفة صالحاً.", Toast.LENGTH_LONG).show();
            return;
        }
        prefs().edit().putString(PREF_JOIN_URL, normalized).apply();
        openGuest(normalized);
    }

    private static String normalizeUrl(String raw) {
        if (raw == null) return null;
        String value = raw.trim();
        if (value.isEmpty()) return null;
        if (value.contains(" ") || value.contains("\n")) return null;
        if (!value.startsWith("http://") && !value.startsWith("https://")) {
            value = "http://" + value;
        }
        Uri uri;
        try {
            uri = Uri.parse(value);
        } catch (Exception e) {
            return null;
        }
        String host = uri.getHost();
        if (host == null || host.isEmpty() || "127.0.0.1".equals(host) || "localhost".equals(host)) {
            return null;
        }
        int port = uri.getPort();
        if (port < 0) port = PORT;
        if (port < 1 || port > 65535) return null;
        String path = uri.getPath();
        if (path == null || path.isEmpty()) path = "/";
        return "http://" + host + ":" + port + path;
    }

    // ---------------------------------------------------------------- host

    private void openHost(boolean fresh) {
        mode = Mode.HOST;
        hostStarting = true;
        freshHost = fresh;
        hostStage = fresh ? "create" : "lobby";
        showLoading("جارٍ تجهيز الغرفة...");
        // الخدمة تبدأ في الخلفية بلا إشعار دائم؛ الإشعار يُطلب فقط عند بدء اللعب.
        RoomService.start(this);
        waitForRoom(0);
    }

    private void startHostRoom() {
        openHost(true);
    }

    /** إلغاء الدخول إلى وضع المضيف والعودة إلى القائمة الرئيسية. */
    private void exitHostToPortal() {
        hostStarting = false;
        freshHost = false;
        hostStage = "create";
        RoomService.stop(this);
        showPortal();
    }

    private void waitForRoom(int attempt) {
        if (destroyed || isFinishing() || mode != Mode.HOST) {
            hostStarting = false;
            return;
        }
        int state = RoomService.getState();
        if (state == RoomService.STATE_READY) {
            hostStarting = false;
            boolean fresh = freshHost;
            freshHost = false;
            loadWebView(fresh ? HOST_URL_FRESH : HOST_URL, true);
            return;
        }
        if (state == RoomService.STATE_ERROR) {
            hostStarting = false;
            showServerError(new Exception(RoomService.getLastError()));
            return;
        }
        if (attempt >= 120) {
            hostStarting = false;
            showServerError(new Exception("انتهت مهلة تشغيل الغرفة."));
            return;
        }
        mainHandler.postDelayed(() -> waitForRoom(attempt + 1), 120);
    }

    private void ensureNotificationPermission() {
        if (Build.VERSION.SDK_INT < 33) return;
        if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
            == PackageManager.PERMISSION_GRANTED) return;
        requestPermissions(
            new String[] { Manifest.permission.POST_NOTIFICATIONS },
            REQ_NOTIFICATIONS
        );
    }

    private void showLoading(String message) {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(BG);

        TextView title = new TextView(this);
        title.setText("صيد المافيا");
        title.setTextColor(CREAM);
        title.setTextSize(30);
        title.setTypeface(Typeface.create("serif", Typeface.BOLD));
        title.setGravity(Gravity.CENTER);
        root.addView(title);

        TextView text = new TextView(this);
        text.setText(message);
        text.setTextColor(MUTED);
        text.setTextSize(15);
        text.setGravity(Gravity.CENTER);
        root.addView(text, margin(0, 14, 0, 0));

        Button back = new Button(this);
        back.setText("تراجع");
        back.setTextColor(CREAM);
        back.setTextSize(16);
        back.setAllCaps(false);
        back.setBackground(rounded(PANEL, GOLD, 1, 14));
        back.setOnClickListener((v) -> exitHostToPortal());
        root.addView(back, margin(0, 28, 0, 0));

        applySystemBarInsets(root);
        setContentView(root);
    }

    private void showServerError(Exception error) {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(BG);
        root.setPadding(dp(32), dp(32), dp(32), dp(32));

        TextView title = new TextView(this);
        title.setText("تعذّر تشغيل الغرفة");
        title.setTextColor(CREAM);
        title.setTextSize(24);
        title.setTypeface(Typeface.create("serif", Typeface.BOLD));
        title.setGravity(Gravity.CENTER);
        root.addView(title);

        TextView body = new TextView(this);
        body.setText("المنفذ " + PORT + " مشغول.\n" + String.valueOf(error.getMessage()));
        body.setTextColor(MUTED);
        body.setTextSize(14);
        body.setGravity(Gravity.CENTER);
        body.setLineSpacing(dp(4), 1f);
        root.addView(body, margin(0, 16, 0, 24));

        Button retry = new Button(this);
        retry.setText("إعادة المحاولة");
        retry.setTextColor(CREAM);
        retry.setTextSize(16);
        retry.setAllCaps(false);
        retry.setBackground(rounded(BURGUNDY, 0, 0, 14));
        retry.setOnClickListener((v) -> startHostRoom());
        root.addView(retry, buttonParams());

        Button back = new Button(this);
        back.setText("رجوع");
        back.setTextColor(MUTED);
        back.setTextSize(15);
        back.setAllCaps(false);
        back.setBackgroundColor(Color.TRANSPARENT);
        back.setOnClickListener((v) -> exitHostToPortal());
        root.addView(back, margin(0, 8, 0, 0));

        applySystemBarInsets(root);
        setContentView(root);
    }

    // ---------------------------------------------------------------- guest

    private void openGuest(String url) {
        mode = Mode.GUEST;
        hostStarting = false;
        if (RoomService.isActive() || RoomService.wasRoomActive(this)) {
            RoomService.stop(this);
        }
        loadWebView(withAppParam(url), false);
    }

    private static String withAppParam(String url) {
        try {
            Uri uri = Uri.parse(url);
            String query = uri.getQuery();
            if (query != null && (query.equals("app=1") || query.startsWith("app=1&")
                || query.contains("&app=1"))) {
                return url;
            }
            return uri.buildUpon().appendQueryParameter("app", "1").build().toString();
        } catch (Exception e) {
            return url;
        }
    }

    /**
     * جسر محدود لصفحة المضيف المحلية: زر «تراجع» وإبلاغ التطبيق بالشاشة
     * الحالية حتى يعمل رجوع نظام أندرويد والإشعار الدائم بشكل صحيح.
     */
    private final class WebBridge {
        @JavascriptInterface
        public void exitHost() {
            runOnUiThread(() -> {
                if (mode == Mode.HOST && "create".equals(hostStage)) {
                    exitHostToPortal();
                } else if (mode == Mode.HOST && "lobby".equals(hostStage)) {
                    // «تراجع» في اللوبي يغلق الغرفة ويعود إلى القائمة الرئيسية.
                    exitHostToPortal();
                }
            });
        }

        @JavascriptInterface
        public void setHostStage(String stage) {
            if (!"create".equals(stage) && !"lobby".equals(stage) && !"game".equals(stage)) {
                return;
            }
            runOnUiThread(() -> {
                if (destroyed || isFinishing() || mode != Mode.HOST) return;
                hostStage = stage;
                if ("game".equals(stage)) {
                    ensureNotificationPermission();
                    RoomService.promote(MainActivity.this);
                } else {
                    RoomService.demote(MainActivity.this);
                }
            });
        }
    }

    // ---------------------------------------------------------------- webview

    private void loadWebView(String url, boolean hostMode) {
        if (destroyed || isFinishing()) return;
        lastWebUrl = url;
        allowedBase = Uri.parse(url);

        destroyWebView();
        webView = new WebView(this);
        webView.setBackgroundColor(BG);
        webView.setLongClickable(false);
        webView.setHapticFeedbackEnabled(false);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(false);
        settings.setTextZoom(100);
        settings.setGeolocationEnabled(false);

        // Disabled for release builds.
        WebView.setWebContentsDebuggingEnabled(false);
        if (hostMode) {
            webView.addJavascriptInterface(new WebBridge(), "MafiaApp");
        }

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return isBlocked(request.getUrl());
            }

            @Override
            @SuppressWarnings("deprecation")
            public boolean shouldOverrideUrlLoading(WebView view, String rawUrl) {
                return isBlocked(Uri.parse(rawUrl));
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame() && mode == Mode.GUEST) {
                    Log.e(TAG, "guest load error: " + error.getDescription());
                    showGuestError();
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage message) {
                Log.d(TAG, "web: " + message.message() + " (" + message.lineNumber() + ")");
                return true;
            }

            @Override
            public boolean onShowFileChooser(
                WebView view,
                ValueCallback<Uri[]> callback,
                FileChooserParams params
            ) {
                if (fileChooserCallback != null) {
                    fileChooserCallback.onReceiveValue(null);
                    fileChooserCallback = null;
                }
                fileChooserCallback = callback;
                Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
                pick.addCategory(Intent.CATEGORY_OPENABLE);
                pick.setType("image/*");
                pick.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try {
                    startActivityForResult(
                        Intent.createChooser(pick, "اختر صورة شخصية"),
                        REQ_FILE_CHOOSER
                    );
                    return true;
                } catch (Exception e) {
                    Log.w(TAG, "could not open image picker", e);
                    fileChooserCallback = null;
                    callback.onReceiveValue(null);
                    return false;
                }
            }
        });

        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(BG);
        frame.addView(webView, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        applySystemBarInsets(frame);
        setContentView(frame);
        webView.loadUrl(url);
    }

    /**
     * Android 15 draws content behind the status and navigation bars. Pad the
     * view by the system bar insets so the web UI is never covered.
     */
    private void applySystemBarInsets(View view) {
        final int baseLeft = view.getPaddingLeft();
        final int baseTop = view.getPaddingTop();
        final int baseRight = view.getPaddingRight();
        final int baseBottom = view.getPaddingBottom();
        view.setOnApplyWindowInsetsListener((v, insets) -> {
            int left;
            int top;
            int right;
            int bottom;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                android.graphics.Insets bars = insets.getInsets(
                    WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                left = bars.left;
                top = bars.top;
                right = bars.right;
                bottom = bars.bottom;
            } else {
                left = insets.getSystemWindowInsetLeft();
                top = insets.getSystemWindowInsetTop();
                right = insets.getSystemWindowInsetRight();
                bottom = insets.getSystemWindowInsetBottom();
            }
            v.setPadding(baseLeft + left, baseTop + top, baseRight + right, baseBottom + bottom);
            return insets;
        });
        view.requestApplyInsets();
    }

    private boolean isBlocked(Uri uri) {
        if (uri == null) return true;
        String scheme = uri.getScheme();
        if ("about".equals(scheme)) return false;
        if (!"http".equals(scheme) && !"https".equals(scheme)) return true;
        String host = uri.getHost();
        String baseHost = allowedBase.getHost();
        if (host == null || baseHost == null) return true;
        if (!host.equalsIgnoreCase(baseHost)) {
            Toast.makeText(this, "الروابط الخارجية غير مدعومة داخل الغرفة.", Toast.LENGTH_SHORT).show();
            return true;
        }
        int port = uri.getPort() < 0 ? ("https".equals(scheme) ? 443 : 80) : uri.getPort();
        int basePort = allowedBase.getPort() < 0
            ? ("https".equals(allowedBase.getScheme()) ? 443 : 80)
            : allowedBase.getPort();
        return port != basePort;
    }

    private void showGuestError() {
        if (destroyed || isFinishing()) return;
        destroyWebView();

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(BG);
        root.setPadding(dp(32), dp(32), dp(32), dp(32));

        TextView title = new TextView(this);
        title.setText("تعذّر الوصول إلى الغرفة");
        title.setTextColor(CREAM);
        title.setTextSize(24);
        title.setTypeface(Typeface.create("serif", Typeface.BOLD));
        title.setGravity(Gravity.CENTER);
        root.addView(title);

        TextView body = new TextView(this);
        body.setText("تأكد أن المضيف فتح الغرفة، وأن الجهازين على نفس الشبكة.");
        body.setTextColor(MUTED);
        body.setTextSize(14);
        body.setGravity(Gravity.CENTER);
        body.setLineSpacing(dp(4), 1f);
        root.addView(body, margin(0, 16, 0, 24));

        Button retry = new Button(this);
        retry.setText("إعادة المحاولة");
        retry.setTextColor(CREAM);
        retry.setTextSize(16);
        retry.setAllCaps(false);
        retry.setBackground(rounded(BURGUNDY, 0, 0, 14));
        retry.setOnClickListener((v) -> loadWebView(lastWebUrl, false));
        root.addView(retry, buttonParams());

        Button back = new Button(this);
        back.setText("رجوع");
        back.setTextColor(MUTED);
        back.setTextSize(15);
        back.setAllCaps(false);
        back.setBackgroundColor(Color.TRANSPARENT);
        back.setOnClickListener((v) -> showPortal());
        root.addView(back, margin(0, 8, 0, 0));

        applySystemBarInsets(root);
        setContentView(root);
    }

    private void destroyWebView() {
        if (webView == null) return;
        try {
            webView.loadUrl("about:blank");
            webView.removeAllViews();
            webView.destroy();
        } catch (Exception ignored) {
        }
        webView = null;
    }

    // ---------------------------------------------------------------- system

    private SharedPreferences prefs() {
        return getSharedPreferences(PREFS, MODE_PRIVATE);
    }

    private int dp(int value) {
        return (int) TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP, value, getResources().getDisplayMetrics());
    }

    private GradientDrawable rounded(int fill, int stroke, int strokeWidthDp, int radiusDp) {
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(fill);
        shape.setCornerRadius(dp(radiusDp));
        if (strokeWidthDp > 0) shape.setStroke(dp(strokeWidthDp), stroke);
        return shape;
    }

    private LinearLayout.LayoutParams margin(int left, int top, int right, int bottom) {
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        params.setMargins(dp(left), dp(top), dp(right), dp(bottom));
        return params;
    }

    private LinearLayout.LayoutParams buttonParams() {
        return new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, dp(56));
    }

    @Override
    public void onBackPressed() {
        if (mode == Mode.HOST) {
            if (hostStarting || "create".equals(hostStage) || "lobby".equals(hostStage)) {
                // قبل بدء اللعب: التراجع يغلق الغرفة ويعود إلى القائمة الرئيسية.
                exitHostToPortal();
                return;
            }
            if (RoomService.isActive()) {
                moveTaskToBack(true);
                Toast.makeText(
                    this,
                    "اللعبة جارية في الخلفية — أوقف الغرفة من إشعار «إغلاق الغرفة».",
                    Toast.LENGTH_LONG
                ).show();
            } else {
                showPortal();
            }
            return;
        }
        if (mode == Mode.GUEST) {
            new AlertDialog.Builder(this)
                .setTitle("مغادرة الغرفة؟")
                .setMessage("ستعود إلى الشاشة الرئيسية ويمكنك الانضمام من جديد.")
                .setPositiveButton("مغادرة", (dialog, which) -> showPortal())
                .setNegativeButton("إلغاء", null)
                .show();
            return;
        }
        moveTaskToBack(true);
    }

    @Override
    protected void onDestroy() {
        destroyed = true;
        destroyWebView();
        super.onDestroy();
    }
}
