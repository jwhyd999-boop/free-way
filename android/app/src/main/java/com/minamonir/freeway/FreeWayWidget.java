package com.minamonir.freeway;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Home screen widget: today's line from the app, tap opens FREE WAY. */
public class FreeWayWidget extends AppWidgetProvider {

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("freeway_widget", Context.MODE_PRIVATE);
    }

    static void update(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, FreeWayWidget.class));
        for (int id : ids) m.updateAppWidget(id, build(c));
    }

    static RemoteViews build(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_freeway);
        String line = prefs(c).getString("line", "");
        if (line == null || line.trim().isEmpty()) line = c.getString(R.string.widget_empty);
        v.setTextViewText(R.id.widget_line, line);
        v.setTextViewText(R.id.widget_date, new SimpleDateFormat("EEEE، d MMMM", new Locale("ar", "EG")).format(new Date()));
        Intent open = new Intent(c, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        v.setOnClickPendingIntent(R.id.widget_root, pi);
        v.setOnClickPendingIntent(R.id.widget_add, pi);
        return v;
    }

    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) m.updateAppWidget(id, build(c));
    }
}
