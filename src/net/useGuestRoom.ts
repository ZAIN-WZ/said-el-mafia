import { useCallback, useEffect, useRef, useState } from 'react';
import type { GameView } from '../game/types';

const SESSION_KEY = 'said-mafia:session:v1';

export interface Session {
  playerId: string;
  token: string;
  name: string;
}

export type GuestStatus = 'connecting' | 'online' | 'offline' | 'no_host' | 'host_offline';

function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.playerId || !parsed?.token) return null;
    return { playerId: String(parsed.playerId), token: String(parsed.token), name: String(parsed.name || '') };
  } catch {
    return null;
  }
}

function saveSession(session: Session | null) {
  try {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
  } catch { /* ignore */ }
}

export function useGuestRoom() {
  const [session, setSession] = useState<Session | null>(() => loadSession());
  const sessionRef = useRef<Session | null>(session);
  sessionRef.current = session;

  const [view, setView] = useState<GameView | null>(null);
  const [status, setStatus] = useState<GuestStatus>('connecting');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingName, setPendingName] = useState('');
  const pendingRef = useRef('');
  const pendingAvatarRef = useRef<string | undefined>(undefined);
  const wsRef = useRef<WebSocket | null>(null);
  const errorTimer = useRef<number | null>(null);

  const flashError = useCallback((text: string) => {
    setError(text);
    if (errorTimer.current) window.clearTimeout(errorTimer.current);
    errorTimer.current = window.setTimeout(() => setError(null), 6000);
  }, []);

  const sendHello = useCallback(() => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const s = sessionRef.current;
    const name = s?.name || pendingRef.current;
    if (!name) return;
    ws.send(JSON.stringify({
      t: 'hello',
      name,
      avatar: s ? undefined : pendingAvatarRef.current,
      playerId: s?.playerId,
      token: s?.token,
    }));
  }, []);

  const handleMessage = useCallback((ev: MessageEvent) => {
    let msg: any;
    try { msg = JSON.parse(String(ev.data)); } catch { return; }
    if (!msg || typeof msg !== 'object') return;

    if (msg.t === 'conn') {
      setStatus(msg.hostOnline ? 'online' : 'no_host');
      if (msg.hostOnline) sendHello();
      return;
    }
    if (msg.t === 'hostOnline') {
      setStatus('online');
      sendHello();
      return;
    }
    if (msg.t === 'hostGone') {
      setStatus((prev) => (prev === 'online' ? 'host_offline' : prev));
      return;
    }
    if (msg.t === 'noHost') {
      setStatus('no_host');
      return;
    }
    if (msg.t === 'pleaseHello') {
      sendHello();
      return;
    }
    if (msg.t === 'kicked') {
      setSession(null);
      saveSession(null);
      setView(null);
      setPendingName('');
      pendingRef.current = '';
      flashError('أخرجك المضيف من الغرفة.');
      return;
    }
    if (msg.t !== 'msg') return;
    const payload = msg.payload;
    if (!payload || typeof payload !== 'object') return;
    switch (payload.type) {
      case 'welcome': {
        const s: Session = {
          playerId: String(payload.playerId),
          token: String(payload.token),
          name: String(payload.name || ''),
        };
        setSession(s);
        saveSession(s);
        setPendingName(s.name);
        pendingRef.current = s.name;
        if (payload.view) setView(payload.view as GameView);
        setStatus('online');
        setError(null);
        // Tell the relay our player identity so a host reload can rebind us.
        window.setTimeout(() => {
          const ws = wsRef.current;
          if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ t: 'hello', name: s.name, playerId: s.playerId, token: s.token }));
          }
        }, 30);
        break;
      }
      case 'state':
        if (payload.view) setView(payload.view as GameView);
        setStatus('online');
        break;
      case 'toast':
        if (payload.kind === 'info') setNotice(String(payload.text || ''));
        else flashError(String(payload.text || 'حدث خطأ.'));
        break;
      case 'joinRejected':
        if (payload.retry) {
          setNotice(String(payload.reason || 'انتظر المضيف...'));
          setStatus('no_host');
        } else {
          flashError(String(payload.reason || 'تعذّر الانضمام.'));
          if (sessionRef.current) {
            setSession(null);
            saveSession(null);
            setView(null);
          }
        }
        break;
      default:
        break;
    }
  }, [flashError, sendHello]);

  const messageRef = useRef(handleMessage);
  messageRef.current = handleMessage;

  useEffect(() => {
    let stopped = false;
    let retry = 0;
    let timer: number | null = null;

    const connect = () => {
      if (stopped) return;
      setStatus((prev) => (prev === 'online' ? prev : 'connecting'));
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      let ws: WebSocket;
      try {
        ws = new WebSocket(`${proto}//${location.host}/ws`);
      } catch {
        timer = window.setTimeout(connect, 1500);
        return;
      }
      wsRef.current = ws;
      ws.onopen = () => {
        retry = 0;
        setStatus('online');
        sendHello();
      };
      ws.onmessage = (ev) => messageRef.current(ev);
      ws.onerror = () => { /* close follows */ };
      ws.onclose = () => {
        if (stopped) return;
        wsRef.current = null;
        setStatus('offline');
        retry += 1;
        timer = window.setTimeout(connect, Math.min(5000, 500 + retry * 500));
      };
    };

    connect();
    return () => {
      stopped = true;
      if (timer) window.clearTimeout(timer);
      try { wsRef.current?.close(); } catch { /* ignore */ }
      wsRef.current = null;
    };
  }, [sendHello]);

  useEffect(() => {
    if (notice) {
      const id = window.setTimeout(() => setNotice(null), 5000);
      return () => window.clearTimeout(id);
    }
  }, [notice]);

  const join = useCallback((name: string, avatar?: string) => {
    const clean = name.trim().replace(/\s+/g, ' ').slice(0, 18);
    if (!clean) {
      flashError('اكتب اسمك أولاً.');
      return;
    }
    pendingRef.current = clean;
    pendingAvatarRef.current = avatar;
    setPendingName(clean);
    setError(null);
    setNotice(null);
    sendHello();
  }, [flashError, sendHello]);

  const leave = useCallback(() => {
    setSession(null);
    saveSession(null);
    setView(null);
    setPendingName('');
    pendingRef.current = '';
    try { wsRef.current?.close(); } catch { /* ignore */ }
  }, []);

  const send = useCallback((type: string, data?: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      flashError('لا يوجد اتصال بالغرفة. جاري إعادة الاتصال...');
      return;
    }
    ws.send(JSON.stringify({ t: 'toHost', payload: { type, ...(data || {}) } }));
  }, [flashError]);

  return {
    session,
    view,
    status,
    error,
    notice,
    pendingName,
    join,
    leave,
    send,
  };
}
