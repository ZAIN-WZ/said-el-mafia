import { useState } from 'react';
import type { GameView } from '../../game/types';
import { ROLES } from '../../game/roles';
import { PlayerChip } from '../../components/PlayerChip';
import { RoleThumb } from '../../components/RoleCard';
import { IconGun, IconHeart, IconSkull, IconTarget } from '../../components/Icons';
import type { Act } from '../types';

export function RevengeScreen({ view, act }: { view: GameView; act: Act }) {
  const revenge = view.revenge;
  const [selected, setSelected] = useState('');
  if (!revenge) {
    return <div className="phase"><p className="muted-text">جاري تجهيز الانتقام...</p></div>;
  }
  const def = view.me.role ? ROLES[view.me.role] : null;

  if (!revenge.youAreActor) {
    return (
      <div className="phase revenge-phase">
        <div className="revenge-head">
          <span className="eyebrow"><IconSkull size={15} /> لحظة الانتقام</span>
          <h1>رصاصة أخيرة...</h1>
          <p>المدينة تحبس أنفاسها قبل أن يُعلن الفجر.</p>
        </div>
        <div className="card-surface waiting-revenge">
          <span className="waiting-orb"><IconTarget size={30} /></span>
          <h2>بانتظار {revenge.actorName}</h2>
          <p>الصياد يسدد رصاصته الأخيرة قبل أن يخرج من اللعبة.</p>
          <p className="mini-note">اللعبة تنتظر اختياره — لا يوجد وقت محدد.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="phase revenge-phase">
      <div className="revenge-head">
        <span className="eyebrow"><IconGun size={15} /> رصاصة الصياد</span>
        <h1>اختر من تصطاده</h1>
        <p>أنت الصياد. قبل أن تغادر، لك رصاصة واحدة.</p>
      </div>

      <div className="revenge-role">
        {view.me.role && <RoleThumb role={view.me.role} />}
        <div>
          <span className="eyebrow">دورك</span>
          <h2>{def?.name}</h2>
          <p>{def?.tagline}</p>
        </div>
      </div>

      <section className="card-surface action-card revenge-card">
        <h3><IconTarget size={18} /> هدفك الأخير</h3>
        <p className="action-hint">اختر لاعباً حياً. لا يمكنك اختيار نفسك، والقرار نهائي.</p>
        <div className="target-grid">
          {revenge.targets.map((t) => {
            const player = view.players.find((p) => p.id === t.id);
            if (!player) return null;
            return (
              <PlayerChip
                key={t.id}
                player={player}
                selected={selected === t.id}
                onClick={() => setSelected(t.id)}
              />
            );
          })}
        </div>
        <button
          type="button"
          className="btn btn-primary btn-block"
          disabled={!selected}
          onClick={() => act('revenge', { targetId: selected })}
        >
          <IconGun size={18} /> تنفيذ الانتقام
        </button>
        <p className="mini-note">
          <IconHeart size={14} /> سينتهي دورك بعد هذا الاختيار. لا يوجد وقت محدد — الجميع ينتظرك.
        </p>
      </section>
    </div>
  );
}
