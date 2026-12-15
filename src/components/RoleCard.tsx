import { ROLES } from '../game/roles';
import type { RoleId } from '../game/types';
import icon from '../assets/brand/icon.jpg';

export function RoleCard({ role, className = '' }: { role: RoleId; className?: string }) {
  const def = ROLES[role];
  return (
    <div className={`role-card ${className}`}>
      <img src={def.card} alt={def.name} draggable={false} />
    </div>
  );
}

export function RoleThumb({ role, className = '' }: { role: RoleId; className?: string }) {
  const def = ROLES[role];
  return (
    <div className={`role-thumb ${className}`}>
      <img src={def.card} alt={def.name} draggable={false} />
    </div>
  );
}

export function FlipCard({
  role,
  flipped,
  onFlip,
}: {
  role: RoleId;
  flipped: boolean;
  onFlip: () => void;
}) {
  const def = ROLES[role];
  return (
    <button
      type="button"
      className={`flip-card ${flipped ? 'is-flipped' : ''}`}
      onClick={onFlip}
      aria-pressed={flipped}
      aria-label={flipped ? `بطاقة ${def.name}` : 'اكشف بطاقتك'}
    >
      <span className="flip-inner">
        <span className="flip-face flip-back">
          <img src={icon} alt="" draggable={false} />
          <span className="flip-back-overlay" />
          <span className="flip-hint">
            <span>بطاقتك السرية</span>
            <strong>اضغط للكشف</strong>
          </span>
        </span>
        <span className="flip-face flip-front">
          <img src={def.card} alt={def.name} draggable={false} />
        </span>
      </span>
    </button>
  );
}
