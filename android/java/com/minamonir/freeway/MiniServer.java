package com.minamonir.freeway;

import android.content.res.AssetManager;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;

/** Tiny static file server over the app assets, so the web app runs on a real http origin. */
public class MiniServer implements Runnable {

    private final AssetManager assets;
    private ServerSocket server;

    public MiniServer(AssetManager a) {
        assets = a;
    }

    /** Binds a stable port so the web app keeps the same origin (and its local data) between launches. */
    public int start(int preferredPort) throws IOException {
        IOException last = null;
        for (int p = preferredPort; p < preferredPort + 12; p++) {
            try {
                server = new ServerSocket(p, 50, InetAddress.getByName("127.0.0.1"));
                Thread t = new Thread(this);
                t.setDaemon(true);
                t.start();
                return server.getLocalPort();
            } catch (IOException e) {
                last = e;
            }
        }
        throw last == null ? new IOException("no port") : last;
    }

    public void stop() {
        try {
            if (server != null) server.close();
        } catch (IOException ignored) {
        }
    }

    public void run() {
        while (server != null && !server.isClosed()) {
            try {
                Socket s = server.accept();
                Thread t = new Thread(new Conn(s));
                t.setDaemon(true);
                t.start();
            } catch (IOException e) {
                break;
            }
        }
    }

    private byte[] readAsset(String name) throws IOException {
        InputStream is = assets.open(name);
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        int n;
        while ((n = is.read(buf)) > 0) bo.write(buf, 0, n);
        is.close();
        return bo.toByteArray();
    }

    class Conn implements Runnable {
        private final Socket socket;

        Conn(Socket s) {
            socket = s;
        }

        public void run() {
            try {
                BufferedReader in = new BufferedReader(new InputStreamReader(socket.getInputStream(), "UTF-8"));
                String line = in.readLine();
                if (line == null) {
                    socket.close();
                    return;
                }
                String path = "/index.html";
                String[] parts = line.split(" ");
                if (parts.length > 1 && parts[1].length() > 0) {
                    path = parts[1];
                }
                int q = path.indexOf('?');
                if (q >= 0) path = path.substring(0, q);
                if (path.equals("/")) path = "/index.html";

                byte[] data;
                try {
                    data = readAsset("www" + path);
                } catch (IOException e) {
                    data = readAsset("www/index.html");
                    path = "/index.html";
                }

                OutputStream out = socket.getOutputStream();
                String head = "HTTP/1.1 200 OK\r\n"
                        + "Content-Type: " + mimeOf(path) + "\r\n"
                        + "Content-Length: " + data.length + "\r\n"
                        + "Cache-Control: no-store\r\n"
                        + "Connection: close\r\n\r\n";
                out.write(head.getBytes("UTF-8"));
                out.write(data);
                out.flush();
                socket.close();
            } catch (Exception e) {
                try {
                    socket.close();
                } catch (Exception ignored) {
                }
            }
        }
    }

    static String mimeOf(String p) {
        String l = p.toLowerCase();
        if (l.endsWith(".html")) return "text/html; charset=utf-8";
        if (l.endsWith(".js") || l.endsWith(".mjs")) return "text/javascript; charset=utf-8";
        if (l.endsWith(".css")) return "text/css; charset=utf-8";
        if (l.endsWith(".json") || l.endsWith(".webmanifest")) return "application/json; charset=utf-8";
        if (l.endsWith(".png")) return "image/png";
        if (l.endsWith(".jpg") || l.endsWith(".jpeg")) return "image/jpeg";
        if (l.endsWith(".svg")) return "image/svg+xml";
        if (l.endsWith(".ttf")) return "font/ttf";
        if (l.endsWith(".woff2")) return "font/woff2";
        if (l.endsWith(".ico")) return "image/x-icon";
        return "application/octet-stream";
    }
}
