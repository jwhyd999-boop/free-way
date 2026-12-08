package com.minamonir.freeway;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;

/** Keeps a focus session alive with a live notification while the app is in the background. */
public class FocusService extends Service {

    public static final String CHANNEL = "freeway_focus";
    public static final String ACTION_START = "com.minamonir.freeway.FOCUS_START";
    public static final String ACTION_STOP = "com.minamonir.freeway.FOCUS_STOP";
    private static final int ID = 4711;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private long endsAt = 0L;
    private String label = "تركيز";
    private boolean running = false;

    private final Runnable tick = new Runnable() {
        public void run() {
            if (!running) return;
            long left = endsAt - System.currentTimeMillis();
            if (left <= 0) {
                show("خلصت الجلسة", "وقت الراحة بقى", true);
                running = false;
                stopForeground(true);
                stopSelf();
                return;
            }
            show(label, clock(left), false);
            handler.postDelayed(this, 1000);
        }
    };

    private static String clock(long ms) {
        long total = Math.max(0, ms / 1000);
        long m = total / 60, s = total % 60;
        return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            running = false;
            handler.removeCallbacks(tick);
            stopForeground(true);
            stopSelf();
            return START_NOT_STICKY;
        }
        if (intent != null) {
            endsAt = intent.getLongExtra("endsAt", System.currentTimeMillis() + 25 * 60000L);
            String l = intent.getStringExtra("label");
            if (l != null && l.length() > 0) label = l;
        }
        if (endsAt <= System.currentTimeMillis()) endsAt = System.currentTimeMillis() + 25 * 60000L;
        createChannel();
        running = true;
        show(label, clock(endsAt - System.currentTimeMillis()), false);
        handler.removeCallbacks(tick);
        handler.postDelayed(tick, 1000);
        return START_STICKY;
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            NotificationChannel ch = new NotificationChannel(CHANNEL, "مؤقت التركيز", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("بيبان طول ما جلسة التركيز شغالة");
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
    }

    private void show(String title, String body, boolean alert) {
        Intent open = new Intent(this, MainActivity.class);
        open.putExtra("route", "focus");
        int pflags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) pflags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pi = PendingIntent.getActivity(this, 0, open, pflags);

        Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(this, CHANNEL)
                : new Notification.Builder(this);
        b.setContentTitle(title)
                .setContentText(body)
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setOngoing(!alert)
                .setOnlyAlertOnce(true)
                .setContentIntent(pi);
        startForeground(ID, b.build());
    }

    @Override
    public void onDestroy() {
        running = false;
        handler.removeCallbacks(tick);
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
