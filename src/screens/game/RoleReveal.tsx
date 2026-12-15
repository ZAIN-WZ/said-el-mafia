import { useEffect, useState } from 'react';
import type { GameView } from '../../game/types';
import { ROLES, teamLabel } from '../../game/roles';
import { FlipCard, RoleThumb } from '../../components/RoleCard';
import { ReadyBar } from '../../components/ReadyBar';
import { IconCards, IconCrown, IconEye, IconShield } from '../../components/Icons';
import type { Act } from '../types';

export function RoleRevealScreen({ view, act }: { view: GameView; act: Act }) {
  const role = view.me.role;
  const [faceUp, setFaceUp] = useState(false);

  useEffect(() => {
    setFaceUp(false);
  }, [role, view.startedAt]);

  if (!role) {
    return <div className="phase"><p className="muted-text">جاري توزيع الأدوار...</p></div>;
  }
  const def = ROLES[role];
  const mafiaTeam = view.me.team === 'mafia';
  const mates = view.players.filter((p) => p.id !== view.me.id && p.team === 'mafia');

  return (
    <div className="phase reveal-phase">
      <div className="phase-head">
        <span className="eyebrow"><IconCards size={14} /> كشف الدور</span>
        <h1>من أنت في هذه المدينة؟</h1>
        <p>اقرأ بطاقتك سراً. لا تُرِها لأحد. اضغط البطاقة لكشف الوجه.</p>
      </div>

      <div className="reveal-stage">
        <FlipCard role={role} flipped={faceUp} onFlip={() => setFaceUp((v) => !v)} />
        {faceUp ? (
          <div className="role-info">
            <div className={`team-ribbon ${mafiaTeam ? 'mafia' : def.team === 'neutral' ? 'neutral' : 'town'}`}>
              {mafiaTeam ? <IconCrown size={15} /> : def.team === 'neutral' ? <IconEye size={15} /> : <IconShield size={15} />}
              {teamLabel(def.team)}
              {def.weight > 1 && <em>صوتك ×{def.weight}</em>}
              {def.id === 'elder' && <em>صوتك ×3 بعد الكشف العلني</em>}
            </div>
            <h2>{def.name}</h2>
            <p className="role-tagline">{def.tagline}</p>
            <p className="role-detail">{def.detail}</p>
          </div>
        ) : (
          <div className="role-locked-note">
            <span className="locked-eye"><IconEye size={26} /></span>
            <h2>بطاقتك مخفية</h2>
            <p>اضغط على البطاقة لتكشف دورك. لن تظهر أي تفاصيل قبل الكشف.</p>
            <small><IconShield size={14} /> اقرأها سراً ثم أكّد أنك شاهدتها.</small>
          </div>
        )}
      </div>

      {faceUp && mafiaTeam && mates.length > 0 && (
        <section className="team-panel">
          <h3><IconCrown size={17} /> فريق المافيا</h3>
          <div className="team-list">
            {mates.map((mate) => (
              <div key={mate.id} className="team-mate">
                {mate.role && <RoleThumb role={mate.role} />}
                <div>
                  <b>{mate.name}</b>
                  <small>{mate.role ? ROLES[mate.role].name : ''}</small>
                </div>
                {!mate.alive && <span className="dead-tag">مات</span>}
              </div>
            ))}
          </div>
          <p className="mini-note">لا تكشف نفسك أمام المدينة.</p>
        </section>
      )}

      {faceUp && !mafiaTeam && (
        <div className="lone-note">
          <IconShield size={17} />
          <span>أنت في صف المدينة. راقب، حلّل، وصوّت بحكمة.</span>
        </div>
      )}

      <ReadyBar
        label="شاهدت بطاقتي"
        waitingLabel="بانتظار بقية اللاعبين"
        done={view.counts.roleConfirmed}
        total={view.counts.revealTotal}
        acted={view.me.hasActed}
        disabled={!faceUp}
        onAct={() => act('confirmRole')}
        hint={
          view.me.hasActed
            ? 'سيبدأ الليل عندما يؤكد الجميع'
            : faceUp
              ? 'أكد بعد قراءة دورك'
              : 'اكشف بطاقتك أولاً لتأكيد دورك'
        }
      />
    </div>
  );
}
