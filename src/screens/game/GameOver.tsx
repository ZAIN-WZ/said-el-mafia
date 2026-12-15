import type { GameView } from '../../game/types';
import { ROLES } from '../../game/roles';
import { RoleThumb } from '../../components/RoleCard';
import { IconCrown, IconRefresh, IconShield, IconSkull, IconStar, IconSun } from '../../components/Icons';

const WINNER = {
  mafia: {
    title: 'فازت المافيا',
    sub: 'غطّى الظلام المدينة... وخرج الصيادون بلا صيد.',
    icon: <IconSkull size={44} />,
    tone: 'mafia',
  },
  town: {
    title: 'فازت المدينة',
    sub: 'أشرقت الحقيقة، وسقط آخر أفراد المافيا.',
    icon: <IconShield size={44} />,
    tone: 'town',
  },
  jester: {
    title: 'فاز المهرج',
    sub: 'الفوضى كانت الخطة... والمدينة رقصت على أنغامه.',
    icon: <IconStar size={44} />,
    tone: 'neutral',
  },
  gambler: {
    title: 'فاز المراهن',
    sub: 'رهانٌ سري واحد... ومدينةٌ كاملة دفعت الثمن.',
    icon: <IconStar size={44} />,
    tone: 'neutral',
  },
} as const;

export function GameOverScreen({
  view,
  isHost,
  onRestart,
}: {
  view: GameView;
  isHost: boolean;
  onRestart?: () => void;
}) {
  const winner = view.winner || 'town';
  const info = WINNER[winner];
  const sorted = [...view.players].sort((a, b) => {
    const order = (team?: string) => team === 'mafia' ? 0 : team === 'town' ? 1 : 2;
    return order(a.team) - order(b.team) || a.seat - b.seat;
  });

  return (
    <div className={`phase over-phase winner-${info.tone}`}>
      <section className="winner-banner">
        <span className="winner-icon">{info.icon}</span>
        <span className="eyebrow"><IconSun size={15} /> انتهت الجولة</span>
        <h1>{info.title}</h1>
        <p>{view.endReason || info.sub}</p>
        {view.endReason && <p className="winner-sub">{info.sub}</p>}
      </section>

      <section className="card-surface roles-reveal">
        <header className="section-head">
          <div>
            <h2>أدوار الجميع</h2>
            <p>كل البطاقات مكشوفة الآن — من كان يخدع من؟</p>
          </div>
          <span className="count-badge">{view.players.length}</span>
        </header>
        <div className="roles-grid">
          {sorted.map((p) => (
            <div key={p.id} className={`revealed-player ${!p.alive ? 'is-dead' : ''}`}>
              {p.role ? <RoleThumb role={p.role} /> : <span className="role-unknown">؟</span>}
              <div className="revealed-copy">
                <b>{p.name}{p.isHost && <IconCrown size={13} />}</b>
                <span>{p.role ? ROLES[p.role].name : '—'}</span>
              </div>
              <span className={`alive-badge ${p.alive ? 'alive' : 'dead'}`}>
                {p.alive ? 'حي' : 'مات'}
              </span>
            </div>
          ))}
        </div>
      </section>

      <details className="log-panel">
        <summary>سجل الأحداث</summary>
        <div className="log-list">
          {view.log.slice(-30).reverse().map((entry) => (
            <div key={entry.id} className={`log-entry log-${entry.kind || 'info'}`}>
              <span className="log-ts">
                {entry.day > 0 ? `يوم ${entry.day}` : 'البداية'}
              </span>
              <p>{entry.text}</p>
            </div>
          ))}
        </div>
      </details>

      {isHost ? (
        <button type="button" className="btn btn-primary btn-lg btn-block" onClick={onRestart}>
          <IconRefresh size={19} /> لعبة جديدة
        </button>
      ) : (
        <div className="waiting-host-note">
          <span className="spinner" />
          <span>بانتظار المضيف لبدء جولة جديدة...</span>
        </div>
      )}
    </div>
  );
}
