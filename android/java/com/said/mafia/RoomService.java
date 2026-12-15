package com.said.mafia;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.IBinder;
import android.util.Log;

/**
 * Keeps the LAN room (and its web server) alive while the app is in the
 * background. The persistent notification is shown only while a game is
 * actually running (promote/demote), not while waiting in the lobby.
 */
public final class RoomService extends Service {
    private static final String TAG = "MafiaRoomService";
    private static final String CHANNEL_ID = "said-mafia-room";
    private static final int NOTIFICATION_ID = 4100;
    private static final int PORT = 8787;
    private static final String PREFS = "said-mafia:native";
    private static final String PREF_ROOM_ACTIVE = "roomActive";
    private static final String PREF_NOTIFY_ON_GAME = "notifyOnGame";

    public static final String ACTION_START = "com.said.mafia.action.START_ROOM";
    public static final String ACTION_PROMOTE = "com.said.mafia.action.PROMOTE_ROOM";
    public static final String ACTION_DEMOTE = "com.said.mafia.action.DEMOTE_ROOM";
    public static final String ACTION_STOP = "com.said.mafia.action.STOP_ROOM";
    public static final String ACTION_ROOM_STOPPED = "com.said.mafia.action.ROOM_STOPPED";

    public static final int STATE_IDLE = 0;
    public static final int STATE_STARTING = 1;
    public static final int STATE_READY = 2;
    public static final int STATE_ERROR = 3;

    private static volatile int state = STATE_IDLE;
    private static volatile String lastError = "";

    private LanServer server;
    private WifiManager.WifiLock wifiLock;
    private boolean stopping;
    private boolean foregrounded;

    public static boolean isActive() {
        return state == STATE_STARTING || state == STATE_READY;
    }

    public static boolean isReady() {
        return state == STATE_READY;
    }

    public static int getState() {
        return state;
    }

    public static String getLastError() {
        return lastError;
    }

    public static boolean wasRoomActive(Context context) {
        try {
            return prefs(context).getBoolean(PREF_ROOM_ACTIVE, false);
        } catch (Exception ignored) {
            return false;
        }
    }

    /** تشغيل الغرفة في الخلفية بلا إشعار دائم (مرحلة الإنشاء واللوبي). */
    public static void start(Context context) {
        Context app = context.getApplicationContext();
        Intent intent = new Intent(app, RoomService.class).setAction(ACTION_START);
        try {
            app.startService(intent);
        } catch (Exception e) {
            Log.e(TAG, "could not start room service", e);
            lastError = String.valueOf(e.getMessage());
            state = STATE_ERROR;
        }
    }

    /** ترقية الخدمة إلى خدمة أمامية بإشعار دائم عند بدء اللعب فعلياً. */
    public static void promote(Context context) {
        Context app = context.getApplicationContext();
        Intent intent = new Intent(app, RoomService.class).setAction(ACTION_PROMOTE);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                app.startForegroundService(intent);
            } else {
                app.startService(intent);
            }
        } catch (Exception e) {
            Log.e(TAG, "could not promote room service", e);
        }
    }

    /** إزالة الإشعار الدائم مع إبقاء الغرفة تعمل (العودة إلى اللوبي). */
    public static void demote(Context context) {
        Context app = context.getApplicationContext();
        Intent intent = new Intent(app, RoomService.class).setAction(ACTION_DEMOTE);
        try {
            app.startService(intent);
        } catch (Exception e) {
            Log.w(TAG, "could not demote room service", e);
        }
    }

    public static void stop(Context context) {
        Context app = context.getApplicationContext();
        try {
            Intent intent = new Intent(app, RoomService.class).setAction(ACTION_STOP);
            app.startService(intent);
        } catch (Exception e) {
            Log.w(TAG, "could not send stop to room service", e);
            app.stopService(new Intent(app, RoomService.class));
        }
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static void setRoomActive(Context context, boolean active) {
        try {
            prefs(context).edit().putBoolean(PREF_ROOM_ACTIVE, active).apply();
        } catch (Exception ignored) {
        }
    }

    private static void setNotifyOnGame(Context context, boolean notify) {
        try {
            prefs(context).edit().putBoolean(PREF_NOTIFY_ON_GAME, notify).apply();
        } catch (Exception ignored) {
        }
    }

    private static boolean shouldNotifyOnGame(Context context) {
        try {
            return prefs(context).getBoolean(PREF_NOTIFY_ON_GAME, false);
        } catch (Exception ignored) {
            return false;
        }
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        createChannel();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        if (ACTION_STOP.equals(action)) {
            shutdown(true);
            return START_NOT_STICKY;
        }
        if (ACTION_DEMOTE.equals(action)) {
            setNotifyOnGame(this, false);
            stopForegroundCompat();
            cancelNotification();
            foregrounded = false;
            if (state == STATE_IDLE || state == STATE_ERROR) {
                stopSelf();
                return START_NOT_STICKY;
            }
            return START_STICKY;
        }

        boolean promote = ACTION_PROMOTE.equals(action);
        boolean freshStart = ACTION_START.equals(action) || promote;
        if (!freshStart && !wasRoomActive(this)) {
            // Service restarted by the system without an active room.
            shutdown(false);
            return START_NOT_STICKY;
        }

        stopping = false;
        if (state == STATE_READY && server != null) {
            if (promote) {
                setNotifyOnGame(this, true);
                foreground();
            }
            return state == STATE_ERROR ? START_NOT_STICKY : START_STICKY;
        }
        if (state == STATE_STARTING) {
            if (promote) {
                setNotifyOnGame(this, true);
                foreground();
            }
            return state == STATE_ERROR ? START_NOT_STICKY : START_STICKY;
        }

        state = STATE_STARTING;
        lastError = "";
        setRoomActive(this, true);
        // عند بدء اللعب نصبح خدمة أمامية فوراً؛ وإلا نبقى خدمة خلفية بلا إشعار.
        if (promote || (!freshStart && shouldNotifyOnGame(this))) {
            setNotifyOnGame(this, true);
            foreground();
        }
        if (state == STATE_ERROR) return START_NOT_STICKY;
        acquireWifiLock();
        new Thread(this::startServer, "mafia-room-start").start();
        return START_STICKY;
    }

    private void startServer() {
        try {
            if (server != null) {
                try {
                    server.stop();
                } catch (Exception ignored) {
                }
                server = null;
            }
            LanServer next = new LanServer(getApplicationContext(), PORT);
            next.start();
            server = next;
            state = STATE_READY;
            lastError = "";
            Log.i(TAG, "room server ready on port " + PORT);
        } catch (Exception e) {
            Log.e(TAG, "room server failed", e);
            lastError = e.getMessage() == null ? e.toString() : e.getMessage();
            state = STATE_ERROR;
            setRoomActive(this, false);
            setNotifyOnGame(this, false);
            releaseWifiLock();
            stopForegroundCompat();
            cancelNotification();
            foregrounded = false;
            stopSelf();
        }
    }

    private void shutdown(boolean notifyUi) {
        if (stopping) return;
        stopping = true;
        state = STATE_IDLE;
        lastError = "";
        setRoomActive(this, false);
        setNotifyOnGame(this, false);
        if (server != null) {
            try {
                server.stop();
            } catch (Exception e) {
                Log.w(TAG, "error stopping room server", e);
            }
            server = null;
        }
        releaseWifiLock();
        stopForegroundCompat();
        cancelNotification();
        foregrounded = false;
        if (notifyUi) {
            Intent stopped = new Intent(ACTION_ROOM_STOPPED).setPackage(getPackageName());
            sendBroadcast(stopped);
        }
        stopSelf();
    }

    @Override
    public void onDestroy() {
        if (server != null) {
            try {
                server.stop();
            } catch (Exception ignored) {
            }
            server = null;
        }
        releaseWifiLock();
        if (state != STATE_ERROR) state = STATE_IDLE;
        // لا نمسح PREF_ROOM_ACTIVE هنا: إن قُتلت الخدمة من النظام يجب أن تعود
        // الغرفة عند إعادة فتح التطبيق. الإيقاف الصريح يمسحه في shutdown().
        super.onDestroy();
    }

    private void foreground() {
        Notification notification = buildNotification();
        try {
            if (Build.VERSION.SDK_INT >= 34) {
                startForeground(
                    NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
                );
            } else {
                startForeground(NOTIFICATION_ID, notification);
            }
            foregrounded = true;
        } catch (Exception e) {
            Log.e(TAG, "startForeground failed", e);
            lastError = String.valueOf(e.getMessage());
            state = STATE_ERROR;
            setRoomActive(this, false);
            setNotifyOnGame(this, false);
            cancelNotification();
            foregrounded = false;
            stopSelf();
        }
    }

    private void cancelNotification() {
        NotificationManager manager =
            (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) manager.cancel(NOTIFICATION_ID);
    }

    private void stopForegroundCompat() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE);
            } else {
                stopForeground(true);
            }
        } catch (Exception ignored) {
        }
    }

    private Notification buildNotification() {
        Intent open = new Intent(this, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent openPending = PendingIntent.getActivity(
            this,
            0,
            open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent close = new Intent(this, RoomService.class).setAction(ACTION_STOP);
        PendingIntent closePending = PendingIntent.getService(
            this,
            1,
            close,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Notification.Builder(this, CHANNEL_ID)
            : new Notification.Builder(this);
        builder
            .setSmallIcon(R.drawable.ic_stat_mafia)
            .setContentTitle("اللعبة جارية — صيد المافيا")
            .setContentText("الغرفة تعمل أثناء اللعب — اضغط للعودة إلى اللعبة.")
            .setContentIntent(openPending)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setCategory(Notification.CATEGORY_SERVICE)
            .addAction(
                new Notification.Action.Builder(
                    android.R.drawable.ic_menu_close_clear_cancel,
                    "إغلاق الغرفة",
                    closePending
                ).build()
            );
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            builder.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        }
        return builder.build();
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager =
            (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        NotificationChannel channel = new NotificationChannel(
            CHANNEL_ID,
            "غرفة صيد المافيا",
            NotificationManager.IMPORTANCE_LOW
        );
        channel.setDescription("إشعار دائم يظهر أثناء اللعب فقط ويُغلق الغرفة عند الضغط عليه.");
        channel.setShowBadge(false);
        manager.createNotificationChannel(channel);
    }

    private void acquireWifiLock() {
        if (wifiLock != null && wifiLock.isHeld()) return;
        try {
            WifiManager manager = (WifiManager) getApplicationContext()
                .getSystemService(Context.WIFI_SERVICE);
            if (manager == null) return;
            wifiLock = manager.createWifiLock(
                WifiManager.WIFI_MODE_FULL_HIGH_PERF,
                "said-mafia:room"
            );
            wifiLock.setReferenceCounted(false);
            wifiLock.acquire();
        } catch (Exception e) {
            Log.w(TAG, "could not acquire Wi-Fi lock", e);
        }
    }

    private void releaseWifiLock() {
        if (wifiLock == null) return;
        try {
            if (wifiLock.isHeld()) wifiLock.release();
        } catch (Exception ignored) {
        }
        wifiLock = null;
    }
}
