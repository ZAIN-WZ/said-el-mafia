import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const PORT = Number(process.env.PORT || 8787);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
};

function lanAddresses() {
  const out = [];
  const nets = os.networkInterfaces();
  for (const [name, entries] of Object.entries(nets)) {
    for (const entry of entries || []) {
      if (entry.family !== 'IPv4' || entry.internal) continue;
      out.push({ name, address: entry.address });
    }
  }
  const score = (n) => {
    if (/^(wlan|wl|wifi|wi-fi)/i.test(n)) return 0;
    if (/^(en|eth)/i.test(n)) return 1;
    if (/^(rmnet|wwan|cell)/i.test(n)) return 2;
    if (/^(docker|veth|virbr|br-|tun|tap|zt|tailscale)/i.test(n)) return 9;
    return 5;
  };
  return out.sort((a, b) => score(a.name) - score(b.name));
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', 'http://localhost');

  if (url.pathname === '/api/info') {
    res.writeHead(200, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    });
    res.end(JSON.stringify({
      name: 'صيد المافيا',
      port: PORT,
      hostname: os.hostname(),
      ips: lanAddresses(),
      distReady: fs.existsSync(path.join(DIST, 'index.html')),
    }));
    return;
  }

  if (url.pathname === '/api/health') {
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('ok');
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400); res.end('Bad request'); return;
  }
  if (pathname === '/') pathname = '/index.html';

  const filePath = path.resolve(DIST, '.' + pathname);
  if (!filePath.startsWith(DIST + path.sep) && filePath !== DIST) {
    res.writeHead(403); res.end('Forbidden'); return;
  }

  const serveIndex = () => {
    const indexPath = path.join(DIST, 'index.html');
    if (!fs.existsSync(indexPath)) {
      res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('لم يتم بناء الواجهة بعد. شغّل: npm run build');
      return;
    }
    res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-cache' });
    fs.createReadStream(indexPath).pipe(res);
  };

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      if (!path.extname(pathname)) { serveIndex(); return; }
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const isAsset = pathname.startsWith('/assets/');
    res.writeHead(200, {
      'content-type': MIME[ext] || 'application/octet-stream',
      'cache-control': isAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
      'content-length': stat.size,
    });
    fs.createReadStream(filePath).pipe(res);
  });
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 2 * 1024 * 1024 });

/** @type {import('ws').WebSocket | null} */
let hostSocket = null;
/** @type {Map<string, {ws: import('ws').WebSocket, meta: any}>} */
const clients = new Map();

let counter = 0;
function nextClientId() {
  counter += 1;
  return 'c' + Date.now().toString(36) + '_' + counter.toString(36) + '_' +
    Math.random().toString(36).slice(2, 8);
}

function send(ws, data) {
  if (ws && ws.readyState === ws.OPEN) {
    try { ws.send(JSON.stringify(data)); } catch { /* ignore */ }
  }
}

function broadcastGuests(data, exceptId) {
  for (const [id, c] of clients) {
    if (id === exceptId) continue;
    send(c.ws, data);
  }
}

function notifyHost(data) {
  if (hostSocket) send(hostSocket, data);
}

function metaOf(value) {
  if (!value || typeof value !== 'object') return {};
  return {
    name: typeof value.name === 'string' ? value.name.slice(0, 24) : undefined,
    avatar: typeof value.avatar === 'string' && value.avatar.length <= 60000
      ? value.avatar
      : undefined,
    playerId: typeof value.playerId === 'string' ? value.playerId.slice(0, 64) : undefined,
    token: typeof value.token === 'string' ? value.token.slice(0, 64) : undefined,
  };
}

wss.on('connection', (ws, req) => {
  const url = new URL(req.url || '/ws', 'http://localhost');
  const isHost = url.searchParams.get('host') === '1';
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });

  if (isHost) {
    if (hostSocket && hostSocket !== ws && hostSocket.readyState === hostSocket.OPEN) {
      try { hostSocket.close(4001, 'replaced'); } catch { /* ignore */ }
    }
    hostSocket = ws;
    send(ws, {
      t: 'clients',
      clients: [...clients.entries()].map(([clientId, c]) => ({ clientId, meta: c.meta })),
    });
    broadcastGuests({ t: 'hostOnline' });

    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch { return; }
      if (!msg || typeof msg !== 'object') return;

      if (msg.t === 'send') {
        const c = clients.get(String(msg.to));
        if (c) send(c.ws, { t: 'msg', payload: msg.payload });
        return;
      }
      if (msg.t === 'broadcast') {
        broadcastGuests({ t: 'msg', payload: msg.payload });
        return;
      }
      if (msg.t === 'listClients') {
        send(ws, {
          t: 'clients',
          clients: [...clients.entries()].map(([clientId, c]) => ({ clientId, meta: c.meta })),
        });
        return;
      }
      if (msg.t === 'requestHellos') {
        broadcastGuests({ t: 'pleaseHello' });
        return;
      }
      if (msg.t === 'kick') {
        const c = clients.get(String(msg.to));
        if (c) {
          send(c.ws, { t: 'kicked' });
          try { c.ws.close(4002, 'kicked'); } catch { /* ignore */ }
        }
      }
    });

    ws.on('close', () => {
      if (hostSocket === ws) {
        hostSocket = null;
        broadcastGuests({ t: 'hostGone' });
      }
    });
    return;
  }

  const clientId = nextClientId();
  const client = { ws, meta: {} };
  clients.set(clientId, client);
  ws.clientId = clientId;
  send(ws, { t: 'conn', clientId, hostOnline: !!hostSocket });

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (!msg || typeof msg !== 'object') return;

    if (msg.t === 'hello') {
      client.meta = metaOf(msg);
      notifyHost({ t: 'clientHello', clientId, meta: client.meta });
      if (!hostSocket) send(ws, { t: 'noHost' });
      return;
    }
    if (msg.t === 'toHost') {
      if (!hostSocket) { send(ws, { t: 'noHost' }); return; }
      notifyHost({ t: 'msg', from: clientId, payload: msg.payload });
    }
  });

  ws.on('close', () => {
    if (clients.delete(clientId)) {
      notifyHost({ t: 'clientGone', clientId });
    }
  });
});

const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) { try { ws.terminate(); } catch { /* ignore */ } continue; }
    ws.isAlive = false;
    try { ws.ping(); } catch { /* ignore */ }
  }
}, 25000);
wss.on('close', () => clearInterval(heartbeat));

server.listen(PORT, '0.0.0.0', () => {
  const ips = lanAddresses().map((x) => x.address);
  console.log('');
  console.log('  صيد المافيا — سيرفر الغرفة');
  console.log('  ------------------------------------');
  console.log('  محلي:   http://localhost:' + PORT + '/?host=1');
  for (const ip of ips) console.log('  شبكة:   http://' + ip + ':' + PORT + '/?host=1');
  console.log('');
});
