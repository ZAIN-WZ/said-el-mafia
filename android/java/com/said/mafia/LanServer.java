package com.said.mafia;

import android.content.Context;
import android.content.res.AssetManager;
import android.os.Build;
import android.util.Base64;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Enumeration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Random;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * LAN room server: serves the built web app from assets, exposes /api/info,
 * and relays the JSON WebSocket protocol used by server/index.mjs.
 */
public final class LanServer {
    private static final String TAG = "MafiaLan";
    private static final String WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
    private static final int MAX_HEADER_BYTES = 64 * 1024;

    private final Context context;
    private final int port;
    private final Object lock = new Object();
    private final Map<String, Client> clients = new LinkedHashMap<>();
    private final ExecutorService pool = Executors.newCachedThreadPool();
    private final Random random = new Random();

    private ServerSocket serverSocket;
    private Thread acceptThread;
    private WsConnection host;
    private int counter;
    private volatile boolean running;

    private static final class Client {
        final String id;
        final WsConnection ws;
        JSONObject meta = new JSONObject();

        Client(String id, WsConnection ws) {
            this.id = id;
            this.ws = ws;
        }
    }

    private static final class IpEntry {
        final String name;
        final String address;

        IpEntry(String name, String address) {
            this.name = name;
            this.address = address;
        }
    }

    public LanServer(Context context, int port) {
        this.context = context;
        this.port = port;
    }

    public int getPort() {
        return port;
    }

    public void start() throws IOException {
        serverSocket = new ServerSocket();
        serverSocket.setReuseAddress(true);
        serverSocket.bind(new InetSocketAddress("0.0.0.0", port));
        running = true;
        acceptThread = new Thread(this::acceptLoop, "mafia-accept");
        acceptThread.start();
        Log.i(TAG, "server listening on 0.0.0.0:" + port);
    }

    public void stop() {
        running = false;
        try {
            if (serverSocket != null) serverSocket.close();
        } catch (IOException ignored) {
        }
        WsConnection currentHost;
        List<Client> currentClients;
        synchronized (lock) {
            currentHost = host;
            host = null;
            currentClients = new ArrayList<>(clients.values());
            clients.clear();
        }
        if (currentHost != null) {
            try {
                currentHost.close(1001, "server stopping");
            } catch (Exception ignored) {
            }
        }
        for (Client client : currentClients) {
            try {
                client.ws.close(1001, "server stopping");
            } catch (Exception ignored) {
            }
        }
        pool.shutdownNow();
        if (acceptThread != null) acceptThread.interrupt();
        Log.i(TAG, "server stopped");
    }

    private void acceptLoop() {
        while (running) {
            try {
                Socket socket = serverSocket.accept();
                socket.setTcpNoDelay(true);
                pool.execute(() -> handle(socket));
            } catch (IOException e) {
                if (running) Log.w(TAG, "accept failed", e);
            }
        }
    }

    private void handle(Socket socket) {
        boolean upgraded = false;
        try {
            socket.setSoTimeout(30000);
            InputStream rawIn = socket.getInputStream();
            BufferedInputStream in = new BufferedInputStream(rawIn);
            OutputStream out = new BufferedOutputStream(socket.getOutputStream());

            String requestLine = readLine(in, 8192);
            if (requestLine == null || requestLine.isEmpty()) return;
            String[] parts = requestLine.split(" ");
            if (parts.length < 2) {
                sendText(out, 400, "Bad request");
                return;
            }
            String method = parts[0].toUpperCase(Locale.ROOT);
            String target = parts[1];

            Map<String, String> headers = new LinkedHashMap<>();
            int headerBytes = 0;
            while (true) {
                String line = readLine(in, 16384);
                if (line == null) return;
                if (line.isEmpty()) break;
                headerBytes += line.length() + 2;
                if (headerBytes > MAX_HEADER_BYTES) {
                    sendText(out, 431, "Headers too large");
                    return;
                }
                int colon = line.indexOf(':');
                if (colon > 0) {
                    headers.put(
                        line.substring(0, colon).trim().toLowerCase(Locale.ROOT),
                        line.substring(colon + 1).trim()
                    );
                }
            }

            if (!"GET".equals(method) && !"HEAD".equals(method)) {
                sendText(out, 405, "Method not allowed");
                return;
            }

            String path = pathOf(target);
            String upgrade = headers.get("upgrade");
            if (upgrade != null && upgrade.equalsIgnoreCase("websocket") && "/ws".equals(path)) {
                String key = headers.get("sec-websocket-key");
                if (key == null || key.isEmpty()) {
                    sendText(out, 400, "Missing WebSocket key");
                    return;
                }
                String accept = sha1Base64(key.trim() + WS_GUID);
                String response = "HTTP/1.1 101 Switching Protocols\r\n"
                    + "Upgrade: websocket\r\n"
                    + "Connection: Upgrade\r\n"
                    + "Sec-WebSocket-Accept: " + accept + "\r\n\r\n";
                out.write(response.getBytes(StandardCharsets.US_ASCII));
                out.flush();
                socket.setSoTimeout(0);
                upgraded = true;
                WsConnection ws = new WsConnection(socket, in, out);
                handleWebSocket(ws, target);
                return;
            }

            if ("/api/info".equals(path)) {
                byte[] body = infoJson().getBytes(StandardCharsets.UTF_8);
                sendBytes(out, 200, "application/json; charset=utf-8", body,
                    "HEAD".equals(method), "no-store");
                return;
            }

            if ("/api/health".equals(path)) {
                byte[] body = "ok".getBytes(StandardCharsets.UTF_8);
                sendBytes(out, 200, "text/plain; charset=utf-8", body,
                    "HEAD".equals(method), "no-store");
                return;
            }

            serveAsset(out, path, "HEAD".equals(method));
        } catch (Exception e) {
            Log.d(TAG, "http connection closed: " + e.getMessage());
        } finally {
            if (!upgraded) closeQuietly(socket);
        }
    }

    private void handleWebSocket(WsConnection ws, String target) {
        boolean isHost = queryHas(target, "host", "1");
        if (isHost) handleHost(ws);
        else handleGuest(ws);
    }

    private void handleHost(WsConnection ws) {
        WsConnection previous;
        synchronized (lock) {
            previous = host;
            host = ws;
        }
        if (previous != null && previous != ws) {
            previous.close(4001, "replaced");
        }
        sendClients(ws);
        broadcastGuests(obj("t", "hostOnline"));

        ws.readLoop(new WsConnection.Listener() {
            @Override
            public void onText(String text) {
                handleHostMessage(ws, text);
            }

            @Override
            public void onClose() {
                boolean wasHost;
                synchronized (lock) {
                    wasHost = host == ws;
                    if (wasHost) host = null;
                }
                if (wasHost) broadcastGuests(obj("t", "hostGone"));
            }
        });
    }

    private void handleGuest(WsConnection ws) {
        String id = nextClientId();
        Client client = new Client(id, ws);
        boolean hostOnline;
        synchronized (lock) {
            clients.put(id, client);
            hostOnline = host != null;
        }
        ws.sendText(obj("t", "conn", "clientId", id, "hostOnline", hostOnline).toString());

        ws.readLoop(new WsConnection.Listener() {
            @Override
            public void onText(String text) {
                handleGuestMessage(client, text);
            }

            @Override
            public void onClose() {
                synchronized (lock) {
                    clients.remove(id);
                }
                notifyHost(obj("t", "clientGone", "clientId", id));
            }
        });
    }

    private void handleHostMessage(WsConnection ws, String text) {
        JSONObject msg = parse(text);
        if (msg == null) return;
        String type = msg.optString("t");

        if ("send".equals(type)) {
            String to = msg.optString("to");
            Client client;
            synchronized (lock) {
                client = clients.get(to);
            }
            if (client != null) {
                client.ws.sendText(obj("t", "msg", "payload", msg.opt("payload")).toString());
            }
            return;
        }

        if ("broadcast".equals(type)) {
            broadcastGuests(obj("t", "msg", "payload", msg.opt("payload")));
            return;
        }

        if ("listClients".equals(type)) {
            sendClients(ws);
            return;
        }

        if ("requestHellos".equals(type)) {
            broadcastGuests(obj("t", "pleaseHello"));
            return;
        }

        if ("kick".equals(type)) {
            String to = msg.optString("to");
            Client client;
            synchronized (lock) {
                client = clients.get(to);
            }
            if (client != null) {
                client.ws.sendText(obj("t", "kicked").toString());
                client.ws.close(4002, "kicked");
            }
        }
    }

    private void handleGuestMessage(Client client, String text) {
        JSONObject msg = parse(text);
        if (msg == null) return;
        String type = msg.optString("t");

        if ("hello".equals(type)) {
            JSONObject meta = new JSONObject();
            try {
                if (msg.has("name") && !msg.isNull("name")) {
                    meta.put("name", clip(msg.optString("name"), 24));
                }
                if (msg.has("playerId") && !msg.isNull("playerId")) {
                    meta.put("playerId", clip(msg.optString("playerId"), 64));
                }
                if (msg.has("token") && !msg.isNull("token")) {
                    meta.put("token", clip(msg.optString("token"), 64));
                }
            } catch (Exception ignored) {
            }
            client.meta = meta;
            notifyHost(obj("t", "clientHello", "clientId", client.id, "meta", meta));

            boolean hostOnline;
            synchronized (lock) {
                hostOnline = host != null;
            }
            if (!hostOnline) client.ws.sendText(obj("t", "noHost").toString());
            return;
        }

        if ("toHost".equals(type)) {
            WsConnection currentHost;
            synchronized (lock) {
                currentHost = host;
            }
            if (currentHost == null) {
                client.ws.sendText(obj("t", "noHost").toString());
            } else {
                currentHost.sendText(
                    obj("t", "msg", "from", client.id, "payload", msg.opt("payload")).toString()
                );
            }
        }
    }

    private void sendClients(WsConnection ws) {
        JSONArray array = new JSONArray();
        synchronized (lock) {
            for (Client client : clients.values()) {
                JSONObject item = new JSONObject();
                try {
                    item.put("clientId", client.id);
                    item.put("meta", client.meta);
                } catch (Exception ignored) {
                }
                array.put(item);
            }
        }
        ws.sendText(obj("t", "clients", "clients", array).toString());
    }

    private void broadcastGuests(JSONObject message) {
        String text = message.toString();
        List<Client> copy;
        synchronized (lock) {
            copy = new ArrayList<>(clients.values());
        }
        for (Client client : copy) client.ws.sendText(text);
    }

    private void notifyHost(JSONObject message) {
        WsConnection currentHost;
        synchronized (lock) {
            currentHost = host;
        }
        if (currentHost != null) currentHost.sendText(message.toString());
    }

    private String nextClientId() {
        counter += 1;
        return "c" + Long.toString(System.currentTimeMillis(), 36)
            + "_" + Integer.toString(counter, 36)
            + "_" + Long.toString(random.nextLong() & 0xFFFFFFFFL, 36);
    }

    private String infoJson() {
        JSONObject out = new JSONObject();
        try {
            out.put("name", "صيد المافيا");
            out.put("port", port);
            out.put("hostname", Build.MANUFACTURER + " " + Build.MODEL);
            JSONArray ips = new JSONArray();
            for (IpEntry entry : lanAddresses()) {
                JSONObject item = new JSONObject();
                item.put("name", entry.name);
                item.put("address", entry.address);
                ips.put(item);
            }
            out.put("ips", ips);
            out.put("distReady", true);
        } catch (Exception ignored) {
        }
        return out.toString();
    }

    private List<IpEntry> lanAddresses() {
        List<IpEntry> result = new ArrayList<>();
        try {
            Enumeration<NetworkInterface> interfaces = NetworkInterface.getNetworkInterfaces();
            while (interfaces != null && interfaces.hasMoreElements()) {
                NetworkInterface network = interfaces.nextElement();
                if (!network.isUp() || network.isLoopback()) continue;
                for (InterfaceAddress iface : network.getInterfaceAddresses()) {
                    if (iface == null) continue;
                    InetAddress address = iface.getAddress();
                    if (address instanceof Inet4Address && !address.isLoopbackAddress()) {
                        result.add(new IpEntry(network.getName(), address.getHostAddress()));
                    }
                }
            }
        } catch (Exception e) {
            Log.w(TAG, "could not list network interfaces", e);
        }
        Collections.sort(result, Comparator.comparingInt(entry -> score(entry.name)));
        return result;
    }

    private static int score(String name) {
        String value = name == null ? "" : name.toLowerCase(Locale.ROOT);
        if (value.matches("^(wlan|wl|wifi|wi-fi).*")) return 0;
        if (value.matches("^(en|eth).*")) return 1;
        if (value.matches("^(rmnet|wwan|cell).*")) return 2;
        if (value.matches("^(docker|veth|virbr|br-|tun|tap|zt|tailscale).*")) return 9;
        return 5;
    }

    private void serveAsset(OutputStream out, String path, boolean head) throws IOException {
        String clean = path == null ? "/" : path;
        if (!clean.startsWith("/")) clean = "/" + clean;
        if (clean.contains("..") || clean.contains("\\")) {
            sendText(out, 403, "Forbidden");
            return;
        }
        if (clean.endsWith("/")) clean += "index.html";

        AssetManager assets = context.getAssets();
        InputStream stream = null;
        String servedPath = clean;
        try {
            stream = assets.open("www" + clean);
        } catch (IOException missing) {
            if (!clean.contains(".")) {
                try {
                    stream = assets.open("www/index.html");
                    servedPath = "/index.html";
                } catch (IOException ignored) {
                }
            }
        }
        if (stream == null) {
            sendText(out, 404, "Not found");
            return;
        }

        byte[] body;
        try {
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            byte[] chunk = new byte[8192];
            int read;
            while ((read = stream.read(chunk)) != -1) buffer.write(chunk, 0, read);
            body = buffer.toByteArray();
        } finally {
            try {
                stream.close();
            } catch (IOException ignored) {
            }
        }

        String cache = servedPath.startsWith("/assets/")
            ? "public, max-age=31536000, immutable"
            : "no-cache";
        sendBytes(out, 200, mimeOf(servedPath), body, head, cache);
    }

    private static String mimeOf(String path) {
        String value = path.toLowerCase(Locale.ROOT);
        if (value.endsWith(".html") || value.endsWith(".htm")) return "text/html; charset=utf-8";
        if (value.endsWith(".js") || value.endsWith(".mjs")) return "text/javascript; charset=utf-8";
        if (value.endsWith(".css")) return "text/css; charset=utf-8";
        if (value.endsWith(".json")) return "application/json; charset=utf-8";
        if (value.endsWith(".webmanifest")) return "application/manifest+json; charset=utf-8";
        if (value.endsWith(".png")) return "image/png";
        if (value.endsWith(".jpg") || value.endsWith(".jpeg")) return "image/jpeg";
        if (value.endsWith(".webp")) return "image/webp";
        if (value.endsWith(".svg")) return "image/svg+xml";
        if (value.endsWith(".ico")) return "image/x-icon";
        if (value.endsWith(".woff2")) return "font/woff2";
        if (value.endsWith(".woff")) return "font/woff";
        if (value.endsWith(".ttf")) return "font/ttf";
        if (value.endsWith(".otf")) return "font/otf";
        if (value.endsWith(".wav")) return "audio/wav";
        if (value.endsWith(".mp3")) return "audio/mpeg";
        return "application/octet-stream";
    }

    private static String pathOf(String target) {
        try {
            URI uri = new URI(target);
            String path = uri.getPath();
            if (path == null || path.isEmpty()) return "/";
            return path;
        } catch (Exception ignored) {
            int query = target.indexOf('?');
            String path = query >= 0 ? target.substring(0, query) : target;
            try {
                path = URLDecoder.decode(path, "UTF-8");
            } catch (Exception ignoredAgain) {
            }
            return path.isEmpty() ? "/" : path;
        }
    }

    private static boolean queryHas(String target, String key, String value) {
        int query = target.indexOf('?');
        if (query < 0) return false;
        String raw = target.substring(query + 1);
        for (String part : raw.split("&")) {
            int equals = part.indexOf('=');
            String name = equals >= 0 ? part.substring(0, equals) : part;
            String current = equals >= 0 ? part.substring(equals + 1) : "";
            if (key.equals(name) && value.equals(current)) return true;
        }
        return false;
    }

    private static String readLine(InputStream in, int max) throws IOException {
        ByteArrayOutputStream buffer = new ByteArrayOutputStream();
        int read;
        while ((read = in.read()) != -1) {
            if (read == '\n') {
                byte[] bytes = buffer.toByteArray();
                int length = bytes.length;
                if (length > 0 && bytes[length - 1] == '\r') length -= 1;
                return new String(bytes, 0, length, StandardCharsets.ISO_8859_1);
            }
            buffer.write(read);
            if (buffer.size() > max) throw new IOException("line too long");
        }
        return null;
    }

    private static void sendBytes(OutputStream out, int status, String type, byte[] body,
                                  boolean headOnly, String cache) throws IOException {
        String reason = reasonOf(status);
        String headers = "HTTP/1.1 " + status + " " + reason + "\r\n"
            + "Content-Type: " + type + "\r\n"
            + "Content-Length: " + body.length + "\r\n"
            + "Cache-Control: " + cache + "\r\n"
            + "Connection: close\r\n"
            + "\r\n";
        out.write(headers.getBytes(StandardCharsets.US_ASCII));
        if (!headOnly) out.write(body);
        out.flush();
    }

    private static void sendText(OutputStream out, int status, String text) throws IOException {
        byte[] body = text.getBytes(StandardCharsets.UTF_8);
        sendBytes(out, status, "text/plain; charset=utf-8", body, false, "no-store");
    }

    private static String reasonOf(int status) {
        switch (status) {
            case 200: return "OK";
            case 400: return "Bad Request";
            case 403: return "Forbidden";
            case 404: return "Not Found";
            case 405: return "Method Not Allowed";
            case 431: return "Request Header Fields Too Large";
            default: return "Error";
        }
    }

    private static String sha1Base64(String input) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-1");
        byte[] hash = digest.digest(input.getBytes(StandardCharsets.US_ASCII));
        return Base64.encodeToString(hash, Base64.NO_WRAP);
    }

    private static JSONObject parse(String text) {
        try {
            return new JSONObject(text);
        } catch (Exception e) {
            return null;
        }
    }

    private static JSONObject obj(Object... pairs) {
        JSONObject object = new JSONObject();
        try {
            for (int i = 0; i + 1 < pairs.length; i += 2) {
                object.put(String.valueOf(pairs[i]), pairs[i + 1]);
            }
        } catch (Exception ignored) {
        }
        return object;
    }

    private static String clip(String value, int max) {
        if (value == null) return null;
        return value.length() > max ? value.substring(0, max) : value;
    }

    private static void closeQuietly(Socket socket) {
        try {
            socket.close();
        } catch (IOException ignored) {
        }
    }
}
