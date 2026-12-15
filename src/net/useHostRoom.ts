import { useCallback, useEffect, useRef, useState } from 'react';
import { MafiaGame } from '../game/engine';
import type { GameView } from '../game/types';

const GAME_KEY = 'said-mafia:game:v1';

export interface ServerInfo {
  name: string;
  port: number;
  hostname: string;
  ips: { name: string; address: string }[];
  distReady: boolean;
}

export type NetStatus = 'connecting' | 'online' | 'offline';

export interface Toast {
  id: number;
  kind: 'error' | 'info';
  text: string;
}

interface WelcomePayload {
  type: 'welcome';
  playerId: string;
  token: string;
  name: string;
  view: GameView | null;
}

function loadEngine(): MafiaGame | null {
  try {
    const raw = localStorage.getItem(GAME_KEY);
    if (!raw) return null;
    return MafiaGame.fromJSON(raw);
  } catch {
    return null;
  }
}

function persist(engine: MafiaGame | null) {
  try {
    if (engine) localStorage.setItem(GAME_KEY, engine.toJSON());
    else localStorage.removeItem(GAME_KEY);
  } catch { /* storage may be full */ }
}

export function useHostRoom() {
  const freshRef = useRef(new URLSearchParams(location.search).get('fresh') === '1');
  const [engine, setEngine] = useState<MafiaGame | null>(() => {
    if (freshRef.current) {
      persist(null);
      return null;
    }
    return loadEngine();
  });
  const engineRef = useRef<MafiaGame | null>(engine);
  engineRef.current = engine;

  // نزيل معامل «fresh» بعد أول تحميل حتى لا تُمسح اللعبة لو أُعيد تحميل الصفحة أثناء الغرفة.
  useEffect(() => {
    if (!freshRef.current) return;
    freshRef.current = false;
    try {
      const url = new URL(location.href);
      url.searchParams.delete('fresh');
      history.replaceState(null, '', url.pathname + url.search + url.hash);
    } catch { /* ignore */ }
  }, []);

  const [, setVersion] = useState(0);
  const [status, setStatus] = useState<NetStatus>('connecting');
  const [serverInfo, setServerInfo] = useState<ServerInfo | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const connRef = useRef(new Map<string, string>());
  const clientRef = useRef(new Map<string, string>());
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((text: string, kind: 'error' | 'info' = 'error') => {
    setToast({ id: Date.now(), kind, text });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

  const sendToClient = useCallback((clientId: string, payload: unknown) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ t: 'send', to: clientId, payload }));
    }
  }, []);

  const sendWelcome = useCallback((playerId: string, token: string, name: string, clientId: string) => {
    const e = engineRef.current;
    connRef.current.set(playerId, clientId);
    clientRef.current.set(clientId, playerId);
    const payload: WelcomePayload = {
      type: 'welcome',
      playerId,
      token,
      name,
      view: e ? e.viewFor(playerId) : null,
    };
    sendToClient(clientId, payload);
  }, [sendToClient]);

  const broadcastState = useCallback(() => {
    const e = engineRef.current;
    const ws = wsRef.current;
    if (!e || !ws || ws.readyState !== WebSocket.OPEN) return;
    for (const [playerId, clientId] of connRef.current) {
      const view = e.viewFor(playerId);
      if (view) {
        ws.send(JSON.stringify({ t: 'send', to: clientId, payload: { type: 'state', view } }));
      }
    }
  }, []);

  const handleClientHello = useCallback((clientId: string, meta: { name?: string; playerId?: string; token?: string; avatar?: string }, fresh: boolean) => {
    const e = engineRef.current;
    if (!e) {
      if (fresh) {
        sendToClient(clientId, {
          type: 'joinRejected',
          retry: true,
          reason: 'المضيف لم يفتح الغرفة بعد. انتظر لحظات وسيتم الاتصال تلقائياً.',
        });
      }
      return;
    }

    if (meta.playerId && meta.token) {
      const res = e.rejoin(meta.playerId, meta.token);
      if (res.ok && res.data) {
        sendWelcome(res.data.id, res.data.token, res.data.name, clientId);
        return;
      }
      if (!fresh) return;
      sendToClient(clientId, {
        type: 'joinRejected',
        reason: 'انتهت صلاحية جلستك. اكتب اسمك من جديد للانضمام.',
      });
      return;
    }

    if (!fresh) return;
    if (e.state.phase !== 'lobby') {
      sendToClient(clientId, {
        type: 'joinRejected',
        reason: 'اللعبة بدأت بالفعل. انتظر حتى تنتهي الجولة الحالية أو اطلب من المضيف إعادة اللعب.',
      });
      return;
    }
    if (!meta.name) {
      sendToClient(clientId, { type: 'joinRejected', reason: 'اكتب اسمك للانضمام.' });
      return;
    }
    const res = e.addPlayer(meta.name, false, meta.avatar);
    if (!res.ok || !res.data) {
      sendToClient(clientId, { type: 'joinRejected', reason: res.error || 'تعذّر الانضمام.' });
      return;
    }
    sendWelcome(res.data.id, res.data.token, res.data.name, clientId);
  }, [sendToClient, sendWelcome]);

  const handleClientGone = useCallback((clientId: string) => {
    const playerId = clientRef.current.get(clientId);
    clientRef.current.delete(clientId);
    if (!playerId) return;
    if (connRef.current.get(playerId) === clientId) {
      connRef.current.delete(playerId);
      engineRef.current?.setConnected(playerId, false);
    }
  }, []);

  const handleClientAction = useCallback((clientId: string, payload: any) => {
    const e = engineRef.current;
    const playerId = clientRef.current.get(clientId);
    if (!e || !playerId) {
      sendToClient(clientId, { type: 'toast', kind: 'error', text: 'اللاعب غير معروف. أعد فتح الرابط.' });
      return;
    }
    if (!payload || typeof payload !== 'object') return;
    let result: { ok: boolean; error?: string } = { ok: true };
    switch (payload.type) {
      case 'confirmRole':
        result = e.confirmRole(playerId);
        break;
      case 'nightAction':
        result = e.submitNightAction(playerId, payload.action);
        break;
      case 'dayReady':
        result = e.markDayReady(playerId);
        break;
      case 'defenseReady':
        result = e.markDefenseReady(playerId);
        break;
      case 'revealElder':
        result = e.revealElder(playerId);
        break;
      case 'previewVote':
        result = e.previewVote(playerId, String(payload.targetId || ''));
        break;
      case 'vote':
        result = e.castVote(playerId, String(payload.targetId || 'skip'));
        break;
      case 'continue':
        result = e.markResultReady(playerId);
        break;
      case 'revenge':
        result = e.submitRevenge(playerId, String(payload.targetId || ''));
        break;
      case 'chat':
        result = e.sendChat(playerId, String(payload.text || ''));
        break;
      case 'updateProfile':
        result = e.updateProfile(
          playerId,
          String(payload.name || ''),
          payload.avatar === null ? null : typeof payload.avatar === 'string' ? payload.avatar : undefined,
        );
        break;
      case 'ping':
        break;
      default:
        result = { ok: false, error: 'إجراء غير معروف.' };
    }
    if (!result.ok) {
      sendToClient(clientId, { type: 'toast', kind: 'error', text: result.error || 'تعذّر تنفيذ الإجراء.' });
    }
  }, [sendToClient]);

  const onWsMessage = useCallback((ev: MessageEvent) => {
    let msg: any;
    try { msg = JSON.parse(String(ev.data)); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    if (msg.t === 'clients') {
      for (const c of msg.clients || []) handleClientHello(c.clientId, c.meta || {}, false);
      return;
    }
    if (msg.t === 'clientHello') {
      handleClientHello(msg.clientId, msg.meta || {}, true);
      return;
    }
    if (msg.t === 'msg') {
      handleClientAction(msg.from, msg.payload);
      return;
    }
    if (msg.t === 'clientGone') {
      handleClientGone(msg.clientId);
    }
  }, [handleClientAction, handleClientGone, handleClientHello]);

  const messageRef = useRef(onWsMessage);
  messageRef.current = onWsMessage;

  useEffect(() => {
    let stopped = false;
    let retry = 0;
    let timer: number | null = null;

    const connect = () => {
      if (stopped) return;
      setStatus('connecting');
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      let ws: WebSocket;
      try {
        ws = new WebSocket(`${proto}//${location.host}/ws?host=1`);
      } catch {
        timer = window.setTimeout(connect, 1500);
        return;
      }
      wsRef.current = ws;
      ws.onopen = () => {
        retry = 0;
        setStatus('online');
        ws.send(JSON.stringify({ t: 'listClients' }));
        ws.send(JSON.stringify({ t: 'requestHellos' }));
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
  }, []);

  useEffect(() => {
    if (!engine) return;
    const unsub = engine.subscribe(() => {
      setVersion((v) => v + 1);
      persist(engine);
      broadcastState();
    });
    persist(engine);
    return unsub;
  }, [engine, broadcastState]);

  useEffect(() => {
    if (!engine) return;
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ t: 'requestHellos' }));
      ws.send(JSON.stringify({ t: 'listClients' }));
    }
  }, [engine]);

  useEffect(() => {
    let stopped = false;
    let timer: number | null = null;
    const load = async () => {
      try {
        const res = await fetch('/api/info', { cache: 'no-store' });
        if (res.ok) {
          const info = (await res.json()) as ServerInfo;
          if (!stopped) setServerInfo(info);
        }
      } catch { /* ignore */ }
    };
    load();
    timer = window.setInterval(load, 12000);
    return () => {
      stopped = true;
      if (timer) window.clearInterval(timer);
    };
  }, []);

  const createRoom = useCallback((name: string, avatar?: string) => {
    if (engineRef.current) return { ok: false, error: 'الغرفة موجودة بالفعل.' };
    const game = new MafiaGame();
    const res = game.createRoom(name, avatar);
    if (!res.ok) return res;
    setEngine(game);
    persist(game);
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ t: 'requestHellos' }));
      ws.send(JSON.stringify({ t: 'listClients' }));
    }
    return res;
  }, []);

  const restart = useCallback(() => {
    const e = engineRef.current;
    if (!e) return;
    e.resetToLobby();
    persist(e);
  }, []);

  const kick = useCallback((playerId: string) => {
    const e = engineRef.current;
    if (!e) return;
    const clientId = connRef.current.get(playerId);
    const res = e.state.phase === 'lobby'
      ? e.removePlayer(playerId)
      : e.kickPlayer(e.state.hostId, playerId);
    if (!res.ok) {
      showToast(res.error || 'تعذّر إخراج اللاعب.');
      return;
    }
    if (clientId) {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ t: 'kick', to: clientId }));
      }
      clientRef.current.delete(clientId);
      connRef.current.delete(playerId);
    }
  }, [showToast]);

  const hostAct = useCallback((type: string, data?: any) => {
    const e = engineRef.current;
    if (!e) return;
    let result: { ok: boolean; error?: string } = { ok: true };
    switch (type) {
      case 'confirmRole':
        result = e.confirmRole(e.state.hostId);
        break;
      case 'nightAction':
        result = e.submitNightAction(e.state.hostId, data?.action);
        break;
      case 'dayReady':
        result = e.markDayReady(e.state.hostId);
        break;
      case 'defenseReady':
        result = e.markDefenseReady(e.state.hostId);
        break;
      case 'revealElder':
        result = e.revealElder(e.state.hostId);
        break;
      case 'previewVote':
        result = e.previewVote(e.state.hostId, String(data?.targetId || ''));
        break;
      case 'vote':
        result = e.castVote(e.state.hostId, String(data?.targetId || 'skip'));
        break;
      case 'continue':
        result = e.markResultReady(e.state.hostId);
        break;
      case 'revenge':
        result = e.submitRevenge(e.state.hostId, String(data?.targetId || ''));
        break;
      case 'chat':
        result = e.sendChat(e.state.hostId, String(data?.text || ''));
        break;
      case 'updateProfile':
        result = e.updateProfile(
          e.state.hostId,
          String(data?.name || ''),
          data?.avatar === null ? null : typeof data?.avatar === 'string' ? data.avatar : undefined,
        );
        break;
      case 'setRoleCount':
        result = e.setRoleCount(data?.role, data?.count);
        break;
      case 'setSetting':
        result = e.setSetting(data?.key, data?.value);
        break;
      case 'start':
        result = e.startGame();
        break;
      case 'leaveGame':
        result = e.leaveGame(e.state.hostId);
        break;
      case 'restartRound':
        result = e.restartRound(e.state.hostId);
        break;
      default:
        result = { ok: false, error: 'إجراء غير معروف.' };
    }
    if (!result.ok) showToast(result.error || 'تعذّر تنفيذ الإجراء.');
    return result;
  }, [showToast]);

  const hostView = engine && engine.state.hostId ? engine.viewFor(engine.state.hostId) : null;

  return {
    engine,
    view: hostView,
    status,
    serverInfo,
    toast,
    createRoom,
    restart,
    kick,
    hostAct,
    showToast,
  };
}
