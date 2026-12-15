package com.said.mafia;

import android.util.Log;

import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Socket;
import java.nio.charset.StandardCharsets;

/**
 * Minimal RFC 6455 WebSocket connection: text frames, fragmentation,
 * ping/pong and close. Binary messages are ignored (the game relay is JSON only).
 */
public final class WsConnection {
    public interface Listener {
        void onText(String text);
        void onClose();
    }

    private static final String TAG = "MafiaWs";
    private static final int MAX_PAYLOAD = 512 * 1024;

    private final Socket socket;
    private final InputStream in;
    private final OutputStream out;
    private final Object sendLock = new Object();
    private volatile boolean open = true;

    public WsConnection(Socket socket, InputStream in, OutputStream out) {
        this.socket = socket;
        this.in = in;
        this.out = out;
    }

    public boolean isOpen() {
        return open;
    }

    public void readLoop(Listener listener) {
        ByteArrayOutputStream fragment = null;
        int fragmentOpcode = 0;
        try {
            while (open) {
                int b0 = in.read();
                if (b0 < 0) break;
                int b1 = in.read();
                if (b1 < 0) break;

                boolean fin = (b0 & 0x80) != 0;
                int opcode = b0 & 0x0F;
                boolean masked = (b1 & 0x80) != 0;
                long len = b1 & 0x7F;

                if (len == 126) {
                    len = ((long) readByte() << 8) | readByte();
                } else if (len == 127) {
                    len = 0;
                    for (int i = 0; i < 8; i += 1) len = (len << 8) | readByte();
                }

                if (len < 0 || len > MAX_PAYLOAD) {
                    close(1009, "too large");
                    break;
                }

                byte[] mask = masked ? readN(4) : null;
                byte[] payload = readN((int) len);
                if (mask != null) {
                    for (int i = 0; i < payload.length; i += 1) {
                        payload[i] ^= mask[i % 4];
                    }
                }

                if (opcode == 0x8) {
                    close(1000, "");
                    break;
                }
                if (opcode == 0x9) {
                    writeFrame(0xA, payload);
                    continue;
                }
                if (opcode == 0xA) {
                    continue;
                }

                if (opcode == 0x1 || opcode == 0x2) {
                    if (!fin) {
                        fragment = new ByteArrayOutputStream();
                        fragment.write(payload);
                        fragmentOpcode = opcode;
                    } else if (opcode == 0x1) {
                        listener.onText(new String(payload, StandardCharsets.UTF_8));
                    }
                    continue;
                }

                if (opcode == 0x0 && fragment != null) {
                    fragment.write(payload);
                    if (fin) {
                        byte[] whole = fragment.toByteArray();
                        if (fragmentOpcode == 0x1) {
                            listener.onText(new String(whole, StandardCharsets.UTF_8));
                        }
                        fragment = null;
                    }
                }
            }
        } catch (EOFException ignored) {
            // client disconnected
        } catch (IOException e) {
            Log.d(TAG, "read closed: " + e.getMessage());
        } catch (Exception e) {
            Log.w(TAG, "read error", e);
        } finally {
            closeQuietly();
            try {
                listener.onClose();
            } catch (Exception ignored) {
            }
        }
    }

    private int readByte() throws IOException {
        int b = in.read();
        if (b < 0) throw new EOFException();
        return b;
    }

    private byte[] readN(int n) throws IOException {
        byte[] buf = new byte[n];
        int off = 0;
        while (off < n) {
            int read = in.read(buf, off, n - off);
            if (read < 0) throw new EOFException();
            off += read;
        }
        return buf;
    }

    public void sendText(String text) {
        if (!open || text == null) return;
        try {
            writeFrame(0x1, text.getBytes(StandardCharsets.UTF_8));
        } catch (IOException e) {
            closeQuietly();
        }
    }

    public void sendPing(byte[] payload) {
        if (!open) return;
        try {
            writeFrame(0x9, payload == null ? new byte[0] : payload);
        } catch (IOException e) {
            closeQuietly();
        }
    }

    private void writeFrame(int opcode, byte[] payload) throws IOException {
        synchronized (sendLock) {
            if (!open) return;
            ByteArrayOutputStream header = new ByteArrayOutputStream();
            header.write(0x80 | (opcode & 0x0F));
            int len = payload.length;
            if (len < 126) {
                header.write(len);
            } else if (len <= 0xFFFF) {
                header.write(126);
                header.write((len >> 8) & 0xFF);
                header.write(len & 0xFF);
            } else {
                header.write(127);
                long value = len;
                for (int i = 7; i >= 0; i -= 1) {
                    header.write((int) ((value >> (8 * i)) & 0xFF));
                }
            }
            out.write(header.toByteArray());
            out.write(payload);
            out.flush();
        }
    }

    public void close(int code, String reason) {
        if (!open) return;
        try {
            byte[] raw = reason == null ? new byte[0] : reason.getBytes(StandardCharsets.UTF_8);
            int copy = Math.min(raw.length, 123);
            byte[] payload = new byte[2 + copy];
            payload[0] = (byte) ((code >> 8) & 0xFF);
            payload[1] = (byte) (code & 0xFF);
            System.arraycopy(raw, 0, payload, 2, copy);
            writeFrame(0x8, payload);
        } catch (Exception ignored) {
            // Socket already closed, or called from the UI thread while the
            // server shuts down (NetworkOnMainThreadException). Either way the
            // socket is closed below.
        } finally {
            closeQuietly();
        }
    }

    private void closeQuietly() {
        open = false;
        try {
            socket.close();
        } catch (IOException ignored) {
        }
    }
}
