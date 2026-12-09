package com.minamonir.freeway;

import android.content.Context;

import com.google.android.gms.auth.blockstore.Blockstore;
import com.google.android.gms.auth.blockstore.BlockstoreClient;
import com.google.android.gms.auth.blockstore.RetrieveBytesRequest;
import com.google.android.gms.auth.blockstore.RetrieveBytesResponse;
import com.google.android.gms.auth.blockstore.StoreBytesData;

import java.nio.charset.StandardCharsets;
import java.util.Collections;

/**
 * Keeps one small blob in Google Play services' Block Store so a reinstall can
 * find the account again. Block Store survives uninstall and comes back when the
 * same Google account installs the app, which app data does not.
 *
 * Only a short reference is stored here (never the password): the account id and a
 * refresh token the app exchanges for a new session. Everything is best effort and
 * never throws into the page: no Play services means no restore, not a crash.
 */
public class SessionVault {
    private static final String KEY = "fw_session";
    private static final int MAX_BYTES = 3900;

    public interface Saved { void done(boolean ok); }
    public interface Loaded { void done(String json); }

    private final BlockstoreClient client;

    public SessionVault(Context context) {
        client = Blockstore.getClient(context);
    }

    public void save(final String json, final Saved cb) {
        try {
            byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
            if (bytes.length > MAX_BYTES) { cb.done(false); return; }
            StoreBytesData data = new StoreBytesData.Builder().setBytes(bytes).setKey(KEY).build();
            client.storeBytes(data).addOnCompleteListener(task -> cb.done(task.isSuccessful()));
        } catch (Throwable t) {
            cb.done(false);
        }
    }

    public void load(final Loaded cb) {
        try {
            RetrieveBytesRequest req = new RetrieveBytesRequest.Builder()
                    .setKeys(Collections.singletonList(KEY))
                    .build();
            client.retrieveBytes(req).addOnCompleteListener(task -> {
                try {
                    if (!task.isSuccessful() || task.getResult() == null) { cb.done(null); return; }
                    RetrieveBytesResponse.BlockstoreData d =
                            task.getResult().getBlockstoreDataMap().get(KEY);
                    if (d == null || d.getBytes() == null) { cb.done(null); return; }
                    cb.done(new String(d.getBytes(), StandardCharsets.UTF_8));
                } catch (Throwable t) {
                    cb.done(null);
                }
            });
        } catch (Throwable t) {
            cb.done(null);
        }
    }
}
