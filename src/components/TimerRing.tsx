import type { CSSProperties } from 'react';
import type { TimerView } from '../game/types';
import { formatTime, useCountdown } from '../net/useClock';
import { IconClock } from './Icons';

export function TimerRing({ timer, compact = false }: { timer: TimerView | null; compact?: boolean }) {
  const remaining = useCountdown(timer);
  if (!timer) return null;
  const total = Math.max(1, timer.totalMs);
  const pct = Math.max(0, Math.min(1, remaining / total));
  const danger = pct <= 0.2;
  const style = {
    '--p': `${Math.round(pct * 360)}deg`,
  } as CSSProperties;

  return (
    <div className={`timer ${danger ? 'is-danger' : ''} ${compact ? 'is-compact' : ''}`}>
      <div className="timer-ring" style={style}>
        <span className="timer-inner">
          <IconClock size={compact ? 14 : 16} />
          <b>{remaining > 0 ? formatTime(remaining) : 'انتهى'}</b>
        </span>
      </div>
      {!compact && <small className="timer-label">{timer.label}</small>}
    </div>
  );
}
