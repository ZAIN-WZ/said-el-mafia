import type { CSSProperties } from 'react';
import { IconCheck } from './Icons';

interface Props {
  label: string;
  waitingLabel?: string;
  done: number;
  total: number;
  acted: boolean;
  disabled?: boolean;
  onAct: () => void;
  hint?: string;
}

export function ReadyBar({ label, waitingLabel, done, total, acted, disabled, onAct, hint }: Props) {
  const pct = total > 0 ? Math.min(1, done / total) : 0;
  const style = {
    '--p': `${Math.round(pct * 360)}deg`,
    '--pct': `${Math.round(pct * 100)}%`,
  } as CSSProperties;

  return (
    <div className={`ready-bar ${acted ? 'is-acted' : ''}`}>
      <div className="ready-ring" style={style}>
        <span className="ready-ring-inner" dir="ltr">
          <b>{done}</b>
          <small>/ {total}</small>
        </span>
      </div>
      <div className="ready-copy">
        <strong>{acted ? (waitingLabel || 'تم — بانتظار البقية') : label}</strong>
        <span>{hint || (total > 0 ? `${done} من ${total} جاهزون` : 'بانتظار اللاعبين')}</span>
      </div>
      <button
        type="button"
        className="btn btn-primary ready-btn"
        onClick={onAct}
        disabled={acted || disabled}
      >
        {acted ? <><IconCheck size={18} /> جاهز</> : label}
      </button>
    </div>
  );
}

export function ProgressPill({ done, total, label }: { done: number; total: number; label: string }) {
  return (
    <div className="progress-pill">
      <span>{label}</span>
      <b dir="ltr">{done} / {total}</b>
      <i><span style={{ width: `${total ? Math.round((done / total) * 100) : 0}%` }} /></i>
    </div>
  );
}
