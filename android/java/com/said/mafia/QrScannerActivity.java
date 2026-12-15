package com.said.mafia;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.hardware.Camera;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.Surface;
import android.view.SurfaceHolder;
import android.view.SurfaceView;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.DecodeHintType;
import com.google.zxing.MultiFormatReader;
import com.google.zxing.PlanarYUVLuminanceSource;
import com.google.zxing.ReaderException;
import com.google.zxing.Result;
import com.google.zxing.common.HybridBinarizer;

import java.util.Collections;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * ماسح رمز QR داخل التطبيق. يستخدم كاميرا الجهاز الخلفية وZXing Core
 * دون أي مكتبة واجهات إضافية أو اتصال بالإنترنت.
 */
public final class QrScannerActivity extends Activity implements SurfaceHolder.Callback, Camera.PreviewCallback {
    public static final String EXTRA_RESULT = "qr_result";

    private static final String TAG = "MafiaQr";
    private static final int BG = 0xFF0B090A;
    private static final int PANEL = 0xFF151011;
    private static final int CREAM = 0xFFF3E9D2;
    private static final int MUTED = 0xFFB9A99B;
    private static final int BURGUNDY = 0xFFA32336;
    private static final int GOLD = 0xFFD99B4E;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService decoder = Executors.newSingleThreadExecutor();
    private final AtomicBoolean decoding = new AtomicBoolean(false);
    private final AtomicBoolean delivered = new AtomicBoolean(false);
    private final MultiFormatReader reader = new MultiFormatReader();

    private SurfaceView surfaceView;
    private Camera camera;
    private boolean surfaceReady;
    private volatile int previewWidth;
    private volatile int previewHeight;
    private volatile int rotationDegrees = 90;
    private int frameCounter;
    private TextView status;
    private Button torchButton;
    private boolean torchOn;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        getWindow().getDecorView().setBackgroundColor(BG);

        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            setResult(RESULT_CANCELED);
            finish();
            return;
        }

        Map<DecodeHintType, Object> hints = new EnumMap<>(DecodeHintType.class);
        hints.put(DecodeHintType.POSSIBLE_FORMATS, Collections.singletonList(BarcodeFormat.QR_CODE));
        hints.put(DecodeHintType.TRY_HARDER, Boolean.TRUE);
        hints.put(DecodeHintType.CHARACTER_SET, "UTF-8");
        reader.setHints(hints);

        buildLayout();
    }

    private void buildLayout() {
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(BG);

        surfaceView = new SurfaceView(this);
        surfaceView.getHolder().addCallback(this);
        root.addView(surfaceView, matchParams());

        ScanFrameView frameView = new ScanFrameView(this);
        root.addView(frameView, matchParams());

        LinearLayout overlay = new LinearLayout(this);
        overlay.setOrientation(LinearLayout.VERTICAL);
        overlay.setGravity(Gravity.CENTER_HORIZONTAL);
        overlay.setPadding(dp(24), dp(26), dp(24), dp(26));

        TextView eyebrow = new TextView(this);
        eyebrow.setText("الانضمام إلى غرفة");
        eyebrow.setTextColor(GOLD);
        eyebrow.setTextSize(12);
        eyebrow.setGravity(Gravity.CENTER);
        overlay.addView(eyebrow);

        TextView title = new TextView(this);
        title.setText("امسح رمز الغرفة");
        title.setTextColor(CREAM);
        title.setTextSize(25);
        title.setTypeface(Typeface.create("serif", Typeface.BOLD));
        title.setGravity(Gravity.CENTER);
        overlay.addView(title, margin(0, 4, 0, 6));

        TextView hint = new TextView(this);
        hint.setText("وجّه الكاميرا نحو رمز QR الظاهر على جهاز المضيف");
        hint.setTextColor(MUTED);
        hint.setTextSize(13);
        hint.setGravity(Gravity.CENTER);
        overlay.addView(hint);

        View spacer = new View(this);
        overlay.addView(spacer, new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        status = new TextView(this);
        status.setText("جارٍ البحث عن الرمز...");
        status.setTextColor(CREAM);
        status.setTextSize(13);
        status.setGravity(Gravity.CENTER);
        overlay.addView(status, margin(0, 0, 0, 12));

        LinearLayout actions = new LinearLayout(this);
        actions.setOrientation(LinearLayout.HORIZONTAL);
        actions.setGravity(Gravity.CENTER);

        torchButton = new Button(this);
        torchButton.setText("الإضاءة");
        torchButton.setTextColor(CREAM);
        torchButton.setTextSize(14);
        torchButton.setAllCaps(false);
        torchButton.setBackground(rounded(PANEL, GOLD, 1, 12));
        torchButton.setOnClickListener((v) -> toggleTorch());
        torchButton.setVisibility(View.GONE);
        LinearLayout.LayoutParams torchParams = new LinearLayout.LayoutParams(0, dp(48), 1f);
        torchParams.setMargins(0, 0, dp(8), 0);
        actions.addView(torchButton, torchParams);

        Button cancel = new Button(this);
        cancel.setText("إلغاء");
        cancel.setTextColor(CREAM);
        cancel.setTextSize(14);
        cancel.setAllCaps(false);
        cancel.setBackground(rounded(BURGUNDY, 0, 0, 12));
        cancel.setOnClickListener((v) -> finish());
        actions.addView(cancel, new LinearLayout.LayoutParams(0, dp(48), 1f));

        overlay.addView(actions, new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        root.addView(overlay, matchParams());
        setContentView(root);
    }

    // ---------------------------------------------------------------- camera

    @Override
    public void surfaceCreated(SurfaceHolder holder) {
        surfaceReady = true;
        openCamera();
    }

    @Override
    public void surfaceChanged(SurfaceHolder holder, int format, int width, int height) {
        // The preview size is owned by the camera; nothing to do here.
    }

    @Override
    public void surfaceDestroyed(SurfaceHolder holder) {
        surfaceReady = false;
        releaseCamera();
    }

    private void openCamera() {
        if (camera != null || !surfaceReady || delivered.get()) return;
        try {
            camera = Camera.open();
            Camera.Parameters params = camera.getParameters();

            Camera.Size size = choosePreviewSize(params.getSupportedPreviewSizes());
            if (size != null) {
                params.setPreviewSize(size.width, size.height);
                previewWidth = size.width;
                previewHeight = size.height;
            } else {
                previewWidth = params.getPreviewSize().width;
                previewHeight = params.getPreviewSize().height;
            }
            params.setPreviewFormat(android.graphics.ImageFormat.NV21);

            List<String> focusModes = params.getSupportedFocusModes();
            boolean continuousFocus = false;
            if (focusModes != null) {
                if (focusModes.contains(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE)) {
                    params.setFocusMode(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE);
                    continuousFocus = true;
                } else if (focusModes.contains(Camera.Parameters.FOCUS_MODE_CONTINUOUS_VIDEO)) {
                    params.setFocusMode(Camera.Parameters.FOCUS_MODE_CONTINUOUS_VIDEO);
                    continuousFocus = true;
                }
            }
            camera.setParameters(params);

            Camera.CameraInfo info = new Camera.CameraInfo();
            Camera.getCameraInfo(0, info);
            int displayRotation = getWindowManager().getDefaultDisplay().getRotation();
            rotationDegrees = displayOrientation(info, displayRotation);
            camera.setDisplayOrientation(rotationDegrees);

            camera.setPreviewDisplay(surfaceView.getHolder());
            camera.startPreview();
            camera.setPreviewCallback(this);

            if (!continuousFocus) scheduleAutofocus();
            setupTorch(params.getSupportedFlashModes());
            mainHandler.post(() -> setStatus("جارٍ البحث عن الرمز..."));
        } catch (Exception e) {
            Log.e(TAG, "camera failed", e);
            releaseCamera();
            showCameraError();
        }
    }

    private static int displayOrientation(Camera.CameraInfo info, int displayRotation) {
        int degrees;
        switch (displayRotation) {
            case Surface.ROTATION_90: degrees = 90; break;
            case Surface.ROTATION_180: degrees = 180; break;
            case Surface.ROTATION_270: degrees = 270; break;
            default: degrees = 0; break;
        }
        int result;
        if (info.facing == Camera.CameraInfo.CAMERA_FACING_FRONT) {
            result = (info.orientation + degrees) % 360;
            result = (360 - result) % 360;
        } else {
            result = (info.orientation - degrees + 360) % 360;
        }
        return result;
    }

    private static Camera.Size choosePreviewSize(List<Camera.Size> sizes) {
        if (sizes == null || sizes.isEmpty()) return null;
        Camera.Size best = null;
        long bestArea = 0;
        long maxArea = 1280L * 720L;
        for (Camera.Size size : sizes) {
            long area = (long) size.width * size.height;
            if (area <= maxArea && area > bestArea) {
                best = size;
                bestArea = area;
            }
        }
        if (best != null) return best;
        best = sizes.get(0);
        for (Camera.Size size : sizes) {
            long area = (long) size.width * size.height;
            if (area < (long) best.width * best.height) best = size;
        }
        return best;
    }

    private void scheduleAutofocus() {
        mainHandler.postDelayed(new Runnable() {
            @Override
            public void run() {
                if (camera == null) return;
                try {
                    camera.autoFocus(null);
                } catch (Exception ignored) {
                }
                mainHandler.postDelayed(this, 2200);
            }
        }, 1200);
    }

    private void setupTorch(List<String> flashModes) {
        if (flashModes == null || !flashModes.contains(Camera.Parameters.FLASH_MODE_TORCH)) {
            torchButton.setVisibility(View.GONE);
            return;
        }
        torchButton.setVisibility(View.VISIBLE);
        torchButton.setText("الإضاءة");
    }

    private void toggleTorch() {
        Camera current = camera;
        if (current == null) return;
        try {
            Camera.Parameters params = current.getParameters();
            torchOn = !torchOn;
            params.setFlashMode(torchOn
                ? Camera.Parameters.FLASH_MODE_TORCH
                : Camera.Parameters.FLASH_MODE_OFF);
            current.setParameters(params);
            torchButton.setText(torchOn ? "إطفاء الإضاءة" : "الإضاءة");
        } catch (Exception e) {
            Log.w(TAG, "torch failed", e);
        }
    }

    private void releaseCamera() {
        Camera current = camera;
        camera = null;
        if (current == null) return;
        try {
            current.setPreviewCallback(null);
        } catch (Exception ignored) {
        }
        try {
            current.stopPreview();
        } catch (Exception ignored) {
        }
        try {
            current.release();
        } catch (Exception ignored) {
        }
        torchOn = false;
        mainHandler.post(() -> {
            if (torchButton != null) {
                torchButton.setText("الإضاءة");
                torchButton.setVisibility(View.GONE);
            }
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (surfaceReady) openCamera();
    }

    @Override
    protected void onPause() {
        releaseCamera();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        releaseCamera();
        decoder.shutdownNow();
        super.onDestroy();
    }

    // ---------------------------------------------------------------- decode

    @Override
    public void onPreviewFrame(byte[] data, Camera source) {
        if (data == null || delivered.get()) return;
        frameCounter += 1;
        if ((frameCounter & 1) != 0) return;
        if (!decoding.compareAndSet(false, true)) return;

        final int width = previewWidth;
        final int height = previewHeight;
        final int rotation = rotationDegrees;
        final byte[] frame = data.clone();
        decoder.execute(() -> {
            try {
                String text = decodeFrame(frame, width, height, rotation);
                if (text != null) {
                    mainHandler.post(() -> {
                        if (delivered.compareAndSet(false, true)) finishWith(text);
                    });
                }
            } catch (Exception e) {
                Log.w(TAG, "decode failed", e);
            } finally {
                decoding.set(false);
            }
        });
    }

    private String decodeFrame(byte[] nv21, int width, int height, int rotation) {
        if (width <= 0 || height <= 0) return null;
        int deg = ((rotation % 360) + 360) % 360;
        if (deg == 0) return tryDecode(nv21, width, height);

        int rotatedWidth = (deg == 180) ? width : height;
        int rotatedHeight = (deg == 180) ? height : width;
        byte[] rotated = rotateY(nv21, width, height, deg);
        return tryDecode(rotated, rotatedWidth, rotatedHeight);
    }

    private String tryDecode(byte[] luminance, int width, int height) {
        PlanarYUVLuminanceSource source = new PlanarYUVLuminanceSource(
            luminance, width, height, 0, 0, width, height, false);
        BinaryBitmap bitmap = new BinaryBitmap(new HybridBinarizer(source));
        try {
            Result result = reader.decodeWithState(bitmap);
            if (result != null) {
                String text = result.getText();
                if (text != null && !text.trim().isEmpty()) return text.trim();
            }
        } catch (ReaderException ignored) {
            // No QR code in this frame.
        } finally {
            reader.reset();
        }
        return null;
    }

    /** يدوّر مستوى الإضاءة (Y) من NV21 بالدرجات المطلوبة لعرض الكاميرا. */
    private static byte[] rotateY(byte[] data, int width, int height, int degrees) {
        int size = width * height;
        byte[] out = new byte[size];
        if (degrees == 180) {
            for (int y = 0; y < height; y += 1) {
                int row = y * width;
                int outRow = (height - 1 - y) * width;
                for (int x = 0; x < width; x += 1) {
                    out[outRow + x] = data[row + (width - 1 - x)];
                }
            }
            return out;
        }
        if (degrees == 90) {
            int outWidth = height;
            for (int y = 0; y < height; y += 1) {
                int row = y * width;
                for (int x = 0; x < width; x += 1) {
                    out[x * outWidth + (height - 1 - y)] = data[row + x];
                }
            }
            return out;
        }
        // 270 degrees clockwise (90 counter-clockwise)
        int outWidth = height;
        for (int y = 0; y < height; y += 1) {
            int row = y * width;
            for (int x = 0; x < width; x += 1) {
                out[(width - 1 - x) * outWidth + y] = data[row + x];
            }
        }
        return out;
    }

    private void finishWith(String text) {
        if (isFinishing()) return;
        releaseCamera();
        Intent data = new Intent();
        data.putExtra(EXTRA_RESULT, text);
        setResult(RESULT_OK, data);
        finish();
    }

    private void showCameraError() {
        if (isFinishing()) return;
        setStatus("تعذّر تشغيل الكاميرا");
        new AlertDialog.Builder(this)
            .setTitle("تعذّر تشغيل الكاميرا")
            .setMessage("قد تكون الكاميرا مستخدمة من تطبيق آخر، أو غير متاحة على هذا الجهاز.")
            .setPositiveButton("إغلاق", (dialog, which) -> finish())
            .setCancelable(false)
            .show();
    }

    private void setStatus(String text) {
        if (status != null) status.setText(text);
    }

    // ---------------------------------------------------------------- helpers

    private FrameLayout.LayoutParams matchParams() {
        return new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
    }

    private LinearLayout.LayoutParams margin(int left, int top, int right, int bottom) {
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        params.setMargins(dp(left), dp(top), dp(right), dp(bottom));
        return params;
    }

    private int dp(int value) {
        return (int) TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP, value, getResources().getDisplayMetrics());
    }

    private android.graphics.drawable.GradientDrawable rounded(
        int fill, int stroke, int strokeWidthDp, int radiusDp) {
        android.graphics.drawable.GradientDrawable shape =
            new android.graphics.drawable.GradientDrawable();
        shape.setColor(fill);
        shape.setCornerRadius(dp(radiusDp));
        if (strokeWidthDp > 0) shape.setStroke(dp(strokeWidthDp), stroke);
        return shape;
    }

    /** إطار مسح مربّع بزوايا ذهبية وخط مسح متحرك فوق معاينة الكاميرا. */
    private static final class ScanFrameView extends View {
        private final Paint scrimPaint = new Paint();
        private final Paint cornerPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint linePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final RectF box = new RectF();
        private float progress;
        private float cornerLength;
        private float lineInset;

        ScanFrameView(android.content.Context context) {
            super(context);
            scrimPaint.setColor(0x8C000000);
            cornerPaint.setColor(0xFFD99B4E);
            cornerPaint.setStyle(Paint.Style.STROKE);
            cornerPaint.setStrokeWidth(dp(context, 3));
            cornerPaint.setStrokeCap(Paint.Cap.ROUND);
            linePaint.setColor(0xFFD99B4E);
            linePaint.setStrokeWidth(dp(context, 2));
            setLayerType(View.LAYER_TYPE_SOFTWARE, null);
        }

        private static float dp(android.content.Context context, int value) {
            return TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP, value, context.getResources().getDisplayMetrics());
        }

        @Override
        protected void onSizeChanged(int w, int h, int oldw, int oldh) {
            super.onSizeChanged(w, h, oldw, oldh);
            float side = Math.min(w * 0.72f, h * 0.46f);
            float left = (w - side) / 2f;
            float top = h * 0.47f - side / 2f;
            box.set(left, top, left + side, top + side);
            cornerLength = side * 0.16f;
            lineInset = dp(getContext(), 18);
            linePaint.setShader(new LinearGradient(
                box.left, 0, box.right, 0,
                new int[] {0x00D99B4E, 0xAAD99B4E, 0x00D99B4E},
                null, Shader.TileMode.CLAMP));
        }

        @Override
        protected void onDraw(Canvas canvas) {
            super.onDraw(canvas);
            float w = getWidth();
            float h = getHeight();
            canvas.drawRect(0, 0, w, box.top, scrimPaint);
            canvas.drawRect(0, box.bottom, w, h, scrimPaint);
            canvas.drawRect(0, box.top, box.left, box.bottom, scrimPaint);
            canvas.drawRect(box.right, box.top, w, box.bottom, scrimPaint);

            float c = cornerLength;
            // top-left
            canvas.drawLine(box.left, box.top, box.left + c, box.top, cornerPaint);
            canvas.drawLine(box.left, box.top, box.left, box.top + c, cornerPaint);
            // top-right
            canvas.drawLine(box.right - c, box.top, box.right, box.top, cornerPaint);
            canvas.drawLine(box.right, box.top, box.right, box.top + c, cornerPaint);
            // bottom-left
            canvas.drawLine(box.left, box.bottom - c, box.left, box.bottom, cornerPaint);
            canvas.drawLine(box.left, box.bottom, box.left + c, box.bottom, cornerPaint);
            // bottom-right
            canvas.drawLine(box.right, box.bottom - c, box.right, box.bottom, cornerPaint);
            canvas.drawLine(box.right - c, box.bottom, box.right, box.bottom, cornerPaint);

            float y = box.top + lineInset + progress * (box.height() - lineInset * 2);
            canvas.drawLine(box.left + lineInset, y, box.right - lineInset, y, linePaint);

            progress += 0.012f;
            if (progress > 1f) progress = 0f;
            postInvalidateOnAnimation();
        }
    }
}
