import type { CSSProperties } from 'react';
import { ROLES } from '../game/roles';
import type { PlayerView } from '../game/types';
import { IconCrown, IconLogout, IconMute, IconSkull } from './Icons';

interface Props {
  player: PlayerView;
  selected?: boolean;
  disabled?: boolean;
  note?: string;
  onClick?: () => void;
  showRole?: boolean;
  isMe?: boolean;
  compact?: boolean;
}

export function PlayerChip({ player, selected, disabled, note, onClick, showRole, isMe, compact }: Props) {
  const initial = player.name.trim().charAt(0) || '؟';
  const roleDef = player.role && (showRole || player.role) ? ROLES[player.role] : null;
  const hue = (player.seat * 47 + 18) % 360;
  const style = { '--hue': String(hue) } as CSSProperties;
  const className = [
    'player-chip',
    selected ? 'is-selected' : '',
    disabled ? 'is-disabled' : '',
    !player.alive ? 'is-dead' : '',
    player.left ? 'is-left' : '',
    player.muted ? 'is-muted' : '',
    isMe ? 'is-me' : '',
    compact ? 'is-compact' : '',
    onClick ? 'is-button' : '',
  ].filter(Boolean).join(' ');

  const content = (
    <>
      <span className="player-avatar" style={style}>
        {player.avatar ? <img src={player.avatar} alt="" /> : <span>{initial}</span>}
        <small>{player.seat}</small>
        {!player.connected && <i className="offline-dot" title="غير متصل" />}
      </span>
      <span className="player-meta">
        <span className="player-name">
          {player.name}
          {player.isHost && <IconCrown size={14} className="crown" />}
          {isMe && <em className="me-tag">أنت</em>}
          {player.revealed && <em className="revealed-tag">مكشوف</em>}
        </span>
        <span className="player-sub">
          {player.left
            ? 'غادر اللعبة'
            : !player.alive
              ? 'خارج اللعبة'
              : player.muted
                ? 'مُسكَّت اليوم'
                : roleDef
                  ? roleDef.name
                  : `مقعد ${player.seat}`}
          {player.alive && !player.left && player.voteWeight > 1 && <b className="weight-badge">×{player.voteWeight}</b>}
        </span>
        {note && <span className="player-note">{note}</span>}
      </span>
      {player.left && <span className="status-icon left"><IconLogout size={18} /></span>}
      {!player.alive && !player.left && <span className="status-icon dead"><IconSkull size={18} /></span>}
      {player.alive && player.muted && <span className="status-icon muted"><IconMute size={18} /></span>}
      {selected && <span className="selected-mark">✓</span>}
    </>
  );

  if (onClick) {
    return (
      <button type="button" className={className} onClick={onClick} disabled={disabled} title={note}>
        {content}
      </button>
    );
  }
  return <div className={className} title={note}>{content}</div>;
}
