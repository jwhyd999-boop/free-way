package com.minamonir.freeway;

import android.app.Activity;
import androidx.activity.ComponentActivity;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialException;
import com.google.android.libraries.identity.googleid.GetGoogleIdOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import androidx.core.content.ContextCompat;
import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.widget.FrameLayout;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONObject;

public class MainActivity extends ComponentActivity {

    public static final String CHANNEL = "freeway_reminders";
    private static final int REQ_SPEECH = 11;
    public static final String VERSION = "2.3";

    private WebView web;
    private MiniServer server;
    private String pendingRoute;

    @Override
    protected void onCreate(Bundle b) {
        try {
            super.onCreate(b);
        } catch (Throwable e) {
            showFatal(e);
            return;
        }
        int bg = Color.parseColor("#FAF7F4");
        getWindow().setStatusBarColor(bg);
        getWindow().setNavigationBarColor(bg);

        try {
            server = new MiniServer(getAssets());
            int port = server.start(47821);
            web = new WebView(this);
            WebSettings s = web.getSettings();
            s.setJavaScriptEnabled(true);
            s.setDomStorageEnabled(true);
            s.setDatabaseEnabled(true);
            s.setSupportZoom(false);
            s.setBuiltInZoomControls(false);
            s.setDisplayZoomControls(false);
            s.setTextZoom(100);
            s.setMediaPlaybackRequiresUserGesture(true);
            web.setBackgroundColor(bg);
            web.setOverScrollMode(View.OVER_SCROLL_NEVER);
            web.addJavascriptInterface(new Bridge(), "FreeWayNative");
            web.setWebViewClient(new WebViewClient() {
                @Override
                public void onPageFinished(WebView v, String url) {
                    deliverRoute();
                }
            });
            web.loadUrl("http://127.0.0.1:" + port + "/index.html");
            setContentView(fitSystemBars(web, bg));
        } catch (Throwable e) {
            showFatal(e);
            return;
        }

        try {
            createChannel();
            askNotifications();
            handleIntent(getIntent());
        } catch (Throwable ignored) {
            // notifications are a bonus; they must never stop the app from opening
        }
    }

    /** Last line of defence: if startup fails, show the reason on screen instead of closing. */
    /** Android 15+ draws edge to edge whatever the app asks for, so the page is inset by the
        status and navigation bars itself instead of sliding under them. */
    private View fitSystemBars(View content, int bg) {
        FrameLayout holder = new FrameLayout(this);
        holder.setBackgroundColor(bg);
        holder.addView(content, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        holder.setOnApplyWindowInsetsListener((v, insets) -> {
            int l, t, r, bo;
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets bars = insets.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.ime());
                l = bars.left; t = bars.top; r = bars.right; bo = bars.bottom;
            } else {
                l = insets.getSystemWindowInsetLeft(); t = insets.getSystemWindowInsetTop();
                r = insets.getSystemWindowInsetRight(); bo = insets.getSystemWindowInsetBottom();
            }
            v.setPadding(l, t, r, bo);
            return insets;
        });
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setStatusBarColor(Color.TRANSPARENT);
            getWindow().setNavigationBarColor(Color.TRANSPARENT);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) c.setSystemBarsAppearance(
                    WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                            | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS,
                    WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                            | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
        }
        holder.requestApplyInsets();
        return holder;
    }

    private void showFatal(Throwable e) {
        try {
            String msg = e == null ? "unknown" : (e.getClass().getSimpleName() + ": " + e.getMessage());
            android.util.Log.e("FREE WAY", "startup failed: " + msg, e);
            android.widget.ScrollView sv = new android.widget.ScrollView(this);
            android.widget.TextView tv = new android.widget.TextView(this);
            tv.setText("FREE WAY مش قادر يفتح\n\n" + msg + "\n\nابعت الصورة دي عشان نصلّحها.");
            tv.setTextColor(0xFFFFFFFF);
            tv.setTextSize(15f);
            tv.setPadding(48, 120, 48, 48);
            sv.setBackgroundColor(0xFF121014);
            sv.addView(tv);
            setContentView(sv);
        } catch (Throwable ignored) {
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIntent(intent);
        deliverRoute();
    }

    private void handleIntent(Intent intent) {
        if (intent == null) return;
        String r = intent.getStringExtra("route");
        if (r != null && r.length() > 0) pendingRoute = r;
    }

    private void deliverRoute() {
        if (pendingRoute == null || web == null) return;
        final String route = pendingRoute;
        pendingRoute = null;
        web.post(new Runnable() {
            public void run() {
                try {
                    web.evaluateJavascript("window.__fwOpen && window.__fwOpen(" + JSONObject.quote(route) + ")", null);
                } catch (Exception ignored) {
                }
            }
        });
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            NotificationChannel ch = new NotificationChannel(CHANNEL, "تذكيرات FREE WAY", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("تذكير بالمهام والأحداث والعادات");
            ch.enableVibration(true);
            ch.setShowBadge(true);
            nm.createNotificationChannel(ch);
        }
    }

    private void askNotifications() {
        if (Build.VERSION.SDK_INT >= 33) {
            if (checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 7);
            }
        }
    }

    @Override
    public void onBackPressed() {
        if (web == null) {
            finish();
            return;
        }
        web.evaluateJavascript("(function(){try{return (window.__fwBack&&window.__fwBack())?'1':'0';}catch(e){return '0';}})()",
                new ValueCallback<String>() {
                    public void onReceiveValue(String value) {
                        if (value == null || value.indexOf("1") < 0) finish();
                    }
                });
    }

    @Override
    protected void onDestroy() {
        if (server != null) server.stop();
        super.onDestroy();
    }

    private boolean hasRecognizer() {
        try {
            Intent i = new Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            return getPackageManager().queryIntentActivities(i, 0).size() > 0;
        } catch (Exception e) {
            return false;
        }
    }

    private void jsCall(final String fn, final String arg) {
        if (web == null) {
            android.util.Log.e("FREE WAY", "jsCall " + fn + " skipped: no WebView");
            return;
        }
        web.post(new Runnable() {
            public void run() {
                try {
                    web.evaluateJavascript("window." + fn + " && window." + fn + "(" + JSONObject.quote(arg) + ")", null);
                } catch (Exception e) {
                    android.util.Log.e("FREE WAY", "jsCall " + fn + " failed: " + e);
                }
            }
        });
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req != REQ_SPEECH) return;
        String text = null;
        if (res == RESULT_OK && data != null) {
            java.util.ArrayList<String> r = data.getStringArrayListExtra(android.speech.RecognizerIntent.EXTRA_RESULTS);
            if (r != null && !r.isEmpty()) text = r.get(0);
        }
        if (text != null && text.trim().length() > 0) jsCall("__fwSpeech", text.trim());
        else jsCall("__fwSpeechError", "cancelled");
    }

    /* ---------------- JS bridge ---------------- */
    /** Google account picker through Credential Manager: the WebView cannot run Google's own sign-in page. */
    private void googleSignIn() {
        android.util.Log.i("FREE WAY", "google: credential manager request");
        try {
            CredentialManager cm = CredentialManager.create(this);
            GetGoogleIdOption option = new GetGoogleIdOption.Builder()
                    .setServerClientId("64423646122-03h2ak9ea5dhe0617qjm2ps23bitjm6k")
                    .setFilterByAuthorizedAccounts(false)
                    .setAutoSelectEnabled(false)
                    .build();
            GetCredentialRequest request = new GetCredentialRequest.Builder()
                    .addCredentialOption(option)
                    .build();
            cm.getCredentialAsync(this, request, null, ContextCompat.getMainExecutor(this),
                    new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                        @Override
                        public void onResult(GetCredentialResponse response) {
                            try {
                                Credential c = response.getCredential();
                                if (c instanceof CustomCredential
                                        && GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(c.getType())) {
                                    GoogleIdTokenCredential g = GoogleIdTokenCredential.createFrom(c.getData());
                                    String name = g.getDisplayName() == null ? "" : g.getDisplayName();
                                    android.util.Log.i("FREE WAY", "google: signed in " + g.getId());
                                    jsCall("__fwGoogle", g.getId() + "|" + name);
                                } else {
                                    jsCall("__fwGoogleError", "unexpected_credential: " + c.getType());
                                }
                            } catch (Exception e) {
                                jsCall("__fwGoogleError", "callback " + e.getClass().getSimpleName() + ": " + e.getMessage());
                            }
                        }

                        @Override
                        public void onError(GetCredentialException e) {
                            android.util.Log.e("FREE WAY", "google: " + e.getType() + " | " + e.getMessage());
                            jsCall("__fwGoogleError", e.getType() + " | " + e.getMessage());
                        }
                    });
        } catch (Exception e) {
            jsCall("__fwGoogleError", "request " + e.getClass().getSimpleName() + ": " + e.getMessage());
        }
    }

    class Bridge {
        @android.webkit.JavascriptInterface
        public void signInWithGoogle() {
            runOnUiThread(new Runnable() {
                public void run() { googleSignIn(); }
            });
        }

        @android.webkit.JavascriptInterface
        public void setWidgetSummary(final String line) {
            runOnUiThread(new Runnable() {
                public void run() {
                    FreeWayWidget.prefs(MainActivity.this).edit().putString("line", line).apply();
                    FreeWayWidget.update(MainActivity.this);
                }
            });
        }


        @JavascriptInterface
        public void scheduleReminder(String id, String title, String body, double atMs, String route) {
            try {
                long at = (long) atMs;
                if (at < System.currentTimeMillis() + 15000L) return;
                AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
                Intent i = new Intent(MainActivity.this, ReminderReceiver.class);
                i.putExtra("id", id);
                i.putExtra("title", title);
                i.putExtra("body", body);
                i.putExtra("route", route);
                int flags = PendingIntent.FLAG_UPDATE_CURRENT;
                if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
                PendingIntent pi = PendingIntent.getBroadcast(MainActivity.this, id.hashCode(), i, flags);
                try {
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
                } catch (Exception e) {
                    am.set(AlarmManager.RTC_WAKEUP, at, pi);
                }
                AlarmStore.put(MainActivity.this, id, title, body, at, route);
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public void cancelAll() {
            try {
                AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
                org.json.JSONArray arr = AlarmStore.list(MainActivity.this);
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject o = arr.optJSONObject(i);
                    if (o == null) continue;
                    Intent it = new Intent(MainActivity.this, ReminderReceiver.class);
                    int flags = PendingIntent.FLAG_UPDATE_CURRENT;
                    if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
                    PendingIntent pi = PendingIntent.getBroadcast(MainActivity.this, o.optString("id").hashCode(), it, flags);
                    am.cancel(pi);
                    pi.cancel();
                }
                AlarmStore.clear(MainActivity.this);
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public void copyText(final String text) {
            runOnUiThread(new Runnable() {
                public void run() {
                    try {
                        ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                        cm.setPrimaryClip(ClipData.newPlainText("freeway", text));
                    } catch (Exception ignored) {
                    }
                }
            });
        }

        @JavascriptInterface
        public void share(final String text) {
            runOnUiThread(new Runnable() {
                public void run() {
                    try {
                        Intent i = new Intent(Intent.ACTION_SEND);
                        i.setType("text/plain");
                        i.putExtra(Intent.EXTRA_TEXT, text);
                        startActivity(Intent.createChooser(i, "شارك FREE WAY"));
                    } catch (Exception ignored) {
                    }
                }
            });
        }

        @JavascriptInterface
        public void toast(final String msg) {
            runOnUiThread(new Runnable() {
                public void run() {
                    Toast.makeText(MainActivity.this, msg, Toast.LENGTH_SHORT).show();
                }
            });
        }

        @JavascriptInterface
        public void startFocus(double endsAtMs, String label) {
            try {
                Intent i = new Intent(MainActivity.this, FocusService.class);
                i.setAction(FocusService.ACTION_START);
                i.putExtra("endsAt", (long) endsAtMs);
                i.putExtra("label", label);
                if (Build.VERSION.SDK_INT >= 26) startForegroundService(i); else startService(i);
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public void stopFocus() {
            try {
                Intent i = new Intent(MainActivity.this, FocusService.class);
                i.setAction(FocusService.ACTION_STOP);
                startService(i);
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public void speakOnce() {
            runOnUiThread(new Runnable() {
                public void run() {
                    try {
                        Intent i = new Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                        i.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                                android.speech.RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                        i.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE, "ar-EG");
                        i.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "ar-EG");
                        i.putExtra(android.speech.RecognizerIntent.EXTRA_PROMPT, "اتكلم…");
                        startActivityForResult(i, REQ_SPEECH);
                    } catch (Exception e) {
                        jsCall("__fwSpeechError", "no-recognizer");
                    }
                }
            });
        }

        private SessionVault vault;

        private SessionVault vault() {
            if (vault == null) vault = new SessionVault(MainActivity.this);
            return vault;
        }

        /** Keep a small account reference in Block Store so a reinstall can find it. */
        @android.webkit.JavascriptInterface
        public void saveSession(final String json) {
            try {
                vault().save(json, ok -> { });
            } catch (Throwable ignored) {
            }
        }

        /** Ask Block Store for the account reference. Always answers, empty when absent. */
        @android.webkit.JavascriptInterface
        public void restoreSession() {
            runOnUiThread(new Runnable() {
                public void run() {
                    try {
                        vault().load(json -> jsCall("__fwSessionRestored", json == null ? "" : json));
                    } catch (Throwable t) {
                        jsCall("__fwSessionRestored", "");
                    }
                }
            });
        }

        @JavascriptInterface
        public String capabilities() {
            JSONObject o = new JSONObject();
            try {
                o.put("version", VERSION);
                o.put("google", false);
                o.put("speech", hasRecognizer());
                o.put("service", false);
                o.put("android", Build.VERSION.SDK_INT);
            } catch (Exception ignored) {
            }
            return o.toString();
        }

        @JavascriptInterface
        public void vibrate(int ms) {
            try {
                Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                if (v == null) return;
                if (Build.VERSION.SDK_INT >= 26) {
                    v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
                } else {
                    v.vibrate(ms);
                }
            } catch (Exception ignored) {
            }
        }
    }
}
