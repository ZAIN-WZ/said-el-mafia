import { useState } from 'react';
import type { GameView } from '../game/types';
import { mafiaTotal, roleSummary, townTotal } from '../game/lobby';
import { PlayerChip } from '../components/PlayerChip';
import { RoleThumb } from '../components/RoleCard';
import { TopBar } from '../components/TopBar';
import { RulesModal } from '../components/RulesModal';
import { IconCrown, IconLogout, IconUsers, IconVote } from '../components/Icons';
import type { GuestStatus } from '../net/useGuestRoom';

export function GuestLobby({
  view,
  status,
  onLeave,
  onProfile,
}: {
  view: GameView;
  status: GuestStatus;
  onLeave: () => void;
  onProfile?: () => void;
}) {
  const [rules, setRules] = useState(false);
  const mafia = mafiaTotal(view.roleCounts);
  const town = townTotal(view.players.length, view.roleCounts);
  const summary = roleSummary(view);

  return (
    <div className="app-shell lobby-shell">
      <TopBar
        phaseLabel="غرفة الانتظار"
        subLabel={`${view.players.length}/15 لاعباً`}
        status={status}
        onRules={() => setRules(true)}
        onProfile={onProfile}
        avatar={view.me.avatar}
      />
      <main className="guest-lobby">
        <section className="card-surface guest-hero">
          <span className="eyebrow"><IconUsers size={14} /> انضممت للغرفة</span>
          <h1>أهلاً {view.me.name}</h1>
          <p className="guest-hero-sub">
            مقعدك رقم <b>{view.me.seat}</b> · المضيف <b>{view.hostName}</b>
          </p>
          <div className="waiting-box">
            <span className="spinner large" />
            <div>
              <strong>بانتظار المضيف لبدء اللعبة</strong>
              <span>سيظهر دورك السري فوراً عند البدء. لا تغلق الصفحة.</span>
            </div>
          </div>
          {status !== 'online' && (
            <p className="inline-warn">
              {status === 'host_offline' ? 'المضيف يعيد الاتصال...' : 'جارٍ إعادة الاتصال بالغرفة...'}
            </p>
          )}
        </section>

        <section className="card-surface">
          <header className="section-head">
            <div>
              <h2><IconUsers size={18} /> اللاعبون</h2>
              <p>{view.players.length} من 15 · تحتاج 5 على الأقل</p>
            </div>
            <span className={`count-badge ${view.players.length >= 5 ? 'ok' : ''}`}>{view.players.length}/15</span>
          </header>
          <div className="player-list">
            {view.players.map((p) => (
              <PlayerChip key={p.id} player={p} isMe={p.id === view.me.id} />
            ))}
          </div>
        </section>

        <section className="card-surface">
          <header className="section-head">
            <div>
              <h2><IconVote size={18} /> تركيبة الأدوار</h2>
              <p>يختارها المضيف — الجميع يراها، لكن الأدوار نفسها سرّية.</p>
            </div>
          </header>
          <div className="comp-strip">
            <span className="sum-pill mafia">مافيا: {mafia}</span>
            <span className="sum-pill town">مدينة: {town}</span>
          </div>
          <div className="summary-roles">
            {summary.map((item) => (
              <div key={item.role} className="summary-role">
                <RoleThumb role={item.role} />
                <span>{item.name}</span>
                <b>×{item.count}</b>
              </div>
            ))}
          </div>
          <p className="mini-note">
            <IconCrown size={14} /> سيوزّع المضيف البطاقات عشوائياً عند الضغط على «بدء اللعبة».
          </p>
        </section>

        <button type="button" className="btn btn-ghost btn-block" onClick={onLeave}>
          <IconLogout size={17} /> مغادرة الغرفة
        </button>
      </main>
      <RulesModal open={rules} onClose={() => setRules(false)} />
    </div>
  );
}
