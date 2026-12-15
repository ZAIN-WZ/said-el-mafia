import { useEffect, useState } from 'react';
import { useHostRoom } from './net/useHostRoom';
import { useGuestRoom } from './net/useGuestRoom';
import { CreateRoomScreen, JoinScreen } from './screens/Home';
import { HostLobby } from './screens/HostLobby';
import { GuestLobby } from './screens/GuestLobby';
import { GameScreen } from './screens/GameScreen';
import { Toast } from './components/Toast';
import { ProfileModal } from './components/Profile';
import { isAppMode } from './profile';
import { IconRefresh } from './components/Icons';

type NativeBridge = {
  exitHost?: () => void;
  setHostStage?: (stage: 'create' | 'lobby' | 'game') => void;
};

function nativeBridge(): NativeBridge | null {
  const bridge = (window as unknown as { MafiaApp?: NativeBridge }).MafiaApp;
  return bridge && typeof bridge === 'object' ? bridge : null;
}

export default function App() {
  const isHost = new URLSearchParams(location.search).get('host') === '1';
  return isHost ? <HostApp /> : <GuestApp />;
}

function HostApp() {
  const host = useHostRoom();
  const appMode = isAppMode();
  const [profileOpen, setProfileOpen] = useState(false);
  const stage: 'create' | 'lobby' | 'game' = !host.engine
    ? 'create'
    : host.view?.phase === 'lobby'
      ? 'lobby'
      : 'game';

  // يُبلغ التطبيق الأصلي بالشاشة الحالية حتى يعمل زر الرجوع في نظام أندرويد.
  useEffect(() => {
    if (appMode) nativeBridge()?.setHostStage?.(stage);
  }, [appMode, stage]);

  const onBack = appMode
    ? () => {
      const bridge = nativeBridge();
      if (bridge?.exitHost) bridge.exitHost();
    }
    : undefined;

  if (!host.engine) {
    return (
      <>
        <CreateRoomScreen
          serverInfo={host.serverInfo}
          onCreate={(name, avatar) => host.createRoom(name, avatar)}
          error={host.toast?.kind === 'error' ? host.toast.text : null}
          onBack={onBack}
        />
        <Toast toast={host.toast} onClose={() => { /* auto hides */ }} />
      </>
    );
  }

  if (!host.view) {
    return (
      <div className="app-shell">
        <div className="fatal-card card-surface">
          <h1>تعذّر العثور على بطاقتك</h1>
          <p>يبدو أن حالة الغرفة تالفة. أعد تحميل الصفحة أو ابدأ غرفة جديدة.</p>
          <button type="button" className="btn btn-primary" onClick={() => location.reload()}>
            <IconRefresh size={18} /> إعادة التحميل
          </button>
        </div>
      </div>
    );
  }

  const view = host.view;
  return (
    <>
      {view.phase === 'lobby' ? (
        <HostLobby
          view={view}
          serverInfo={host.serverInfo}
          onAction={host.hostAct}
          onStart={() => host.hostAct('start')}
          onKick={host.kick}
          onProfile={appMode ? () => setProfileOpen(true) : undefined}
          onBack={onBack}
        />
      ) : (
        <GameScreen
          view={view}
          act={host.hostAct}
          status={host.status}
          isHost
          onRestart={host.restart}
          onKick={host.kick}
          onLeaveGame={() => host.hostAct('leaveGame')}
          onRestartRound={() => host.hostAct('restartRound')}
        />
      )}
      {appMode && (
        <ProfileModal
          open={profileOpen}
          name={view.me.name}
          avatar={view.me.avatar}
          onClose={() => setProfileOpen(false)}
          onSave={(name, avatar) => host.hostAct('updateProfile', { name, avatar: avatar ?? null })}
        />
      )}
      <Toast toast={host.toast} onClose={() => { /* auto hides */ }} />
    </>
  );
}

function GuestApp() {
  const guest = useGuestRoom();
  const appMode = isAppMode();
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  if (!guest.view) {
    return (
      <>
        <JoinScreen
          session={guest.session}
          status={guest.status}
          error={guest.error}
          notice={guest.notice}
          pendingName={guest.pendingName}
          onJoin={guest.join}
          onLeave={guest.leave}
        />
        {guest.error && guest.session && (
          <Toast toast={{ kind: 'error', text: guest.error }} onClose={() => { /* auto */ }} />
        )}
      </>
    );
  }

  const toast = guest.error
    ? { kind: 'error' as const, text: guest.error }
    : guest.notice && dismissed !== guest.notice
      ? { kind: 'info' as const, text: guest.notice }
      : null;

  return (
    <>
      {guest.view.phase === 'lobby' ? (
        <GuestLobby
          view={guest.view}
          status={guest.status}
          onLeave={guest.leave}
          onProfile={appMode ? () => setProfileOpen(true) : undefined}
        />
      ) : (
        <GameScreen
          view={guest.view}
          act={guest.send}
          status={guest.status}
          isHost={false}
        />
      )}
      {appMode && guest.view && (
        <ProfileModal
          open={profileOpen}
          name={guest.view.me.name}
          avatar={guest.view.me.avatar}
          onClose={() => setProfileOpen(false)}
          onSave={(name, avatar) => {
            const view = guest.view;
            if (!view) return { ok: false, error: 'انتهت الجلسة.' };
            if (view.players.some((p) => p.id !== view.me.id && p.name.toLowerCase() === name.toLowerCase())) {
              return { ok: false, error: 'هذا الاسم مستخدم بالفعل. اختر اسماً آخر.' };
            }
            guest.send('updateProfile', { name, avatar: avatar ?? null });
            return { ok: true };
          }}
        />
      )}
      <Toast
        toast={toast}
        onClose={() => {
          if (guest.notice) setDismissed(guest.notice);
        }}
      />
    </>
  );
}
