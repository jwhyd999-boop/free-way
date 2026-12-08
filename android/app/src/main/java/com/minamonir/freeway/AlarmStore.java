package com.minamonir.freeway;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

/** Keeps the scheduled reminders on disk so a reboot can restore them. */
public class AlarmStore {

    private static final String PREF = "fw_alarms";
    private static final String KEY = "list";

    public static synchronized JSONArray list(Context ctx) {
        SharedPreferences sp = ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE);
        try {
            return new JSONArray(sp.getString(KEY, "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    public static synchronized void save(Context ctx, JSONArray arr) {
        SharedPreferences sp = ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE);
        sp.edit().putString(KEY, arr.toString()).apply();
    }

    public static synchronized void put(Context ctx, String id, String title, String body, long at, String route) {
        JSONArray arr = list(ctx);
        JSONArray next = new JSONArray();
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o != null && !id.equals(o.optString("id"))) next.put(o);
        }
        try {
            JSONObject o = new JSONObject();
            o.put("id", id);
            o.put("title", title == null ? "" : title);
            o.put("body", body == null ? "" : body);
            o.put("at", at);
            o.put("route", route == null ? "" : route);
            next.put(o);
        } catch (Exception ignored) {
        }
        save(ctx, next);
    }

    public static synchronized void clear(Context ctx) {
        save(ctx, new JSONArray());
    }
}
