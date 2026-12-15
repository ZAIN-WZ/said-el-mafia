import { useEffect, useState } from 'react';
import type { GameView } from '../game/types';
import type { GuestStatus } from '../net/useGuestRoom';
import type { NetStatus } from '../net/useHostRoom';
import { TopBar } from '../components/TopBar';
import { TimerRing } from '../components/TimerRing';
import { RulesModal } from '../components/RulesModal';
import { HostControls } from '../components/HostControls';
import type { Act } from './types';
import { RoleRevealScreen } from './game/RoleReveal';
import { NightScreen } from './game/Night';
import { DayScreen } from './game/Day';
import { VotingScreen } from './game/Voting';
import { DefenseScreen } from './game/Defense';
import { VoteResultScreen } from './game/VoteResult';
import { RevengeScreen } from './game/Revenge';
import { GameOverScreen } from './game/GameOver';
import { IconMoon, IconSun, IconWifiOff } from '../components/Icons';

function phaseLabel(view: GameView): string {
  switch (view.phase) {
    case 'reveal': return 'كشف الأدوار';
    case 'night': return `الليلة ${view.night}`;
    case 'day': return `نهار اليوم ${view.day}`;
    case 'voting': return view.voteRound > 1 ? `إعادة تصويت اليوم ${view.day}` : `تصويت اليوم ${view.day}`;
    case 'defense': return `دفاع اليوم ${view.day}`;
    case 'vote_result': return 'نتيجة التصويت';
    case 'revenge': return 'الانتقام';
    case 'over': return 'نهاية الجولة';
    default: return 'الغرفة';
  }
}

export function GameScreen({
  view,
  act,
  status,
  isHost,
  onRestart,
  onKick,
  onLeaveGame,
  onRestartRound,
  onProfile,
}: {
  view: GameView;
  act: Act;
  status: NetStatus | GuestStatus;
  isHost: boolean;
  onRestart?: () => void;
  onKick?: (playerId: string) => void;
  onLeaveGame?: () => void;
  onRestartRound?: () => void;
  onProfile?: () => void;
}) {
  const [rules, setRules] = useState(false);
  const [manage, setManage] = useState(false);
  const canManage = isHost && !!onKick && !!onLeaveGame && !!onRestartRound && view.phase !== 'over';

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [view.phase, view.day, view.night]);

  const body = (() => {
    switch (view.phase) {
      case 'reveal':
        return <RoleRevealScreen view={view} act={act} />;
      case 'night':
        return <NightScreen view={view} act={act} />;
      case 'day':
        return <DayScreen view={view} act={act} />;
      case 'voting':
        return <VotingScreen view={view} act={act} />;
      case 'defense':
        return <DefenseScreen view={view} act={act} />;
      case 'vote_result':
        return <VoteResultScreen view={view} act={act} />;
      case 'revenge':
        return <RevengeScreen view={view} act={act} />;
      case 'over':
        return <GameOverScreen view={view} isHost={isHost} onRestart={onRestart} />;
      default:
        return null;
    }
  })();

  const offline = status !== 'online';

  return (
    <div className="app-shell game-shell">
      <TopBar
        phaseLabel={phaseLabel(view)}
        subLabel={view.phase === 'night' || view.phase === 'day' ? `${view.counts.alive} أحياء` : undefined}
        status={status}
        onRules={() => setRules(true)}
        onProfile={onProfile}
        avatar={view.me.avatar}
        onManage={canManage ? () => setManage(true) : undefined}
        timer={view.timer && view.phase !== 'day' ? <TimerRing timer={view.timer} compact /> : null}
      />
      {offline && (
        <div className="net-banner">
          <IconWifiOff size={16} />
          <span>
            {status === 'host_offline'
              ? 'المضيف يعيد الاتصال... ستعود اللعبة تلقائياً.'
              : status === 'no_host'
                ? 'بانتظار المضيف...'
                : 'انقطع الاتصال — جاري إعادة المحاولة تلقائياً.'}
          </span>
        </div>
      )}
      <main className="game-main">{body}</main>
      {view.phase !== 'night' && view.phase !== 'over' && (
        <div className="ambient-corner">
          {view.phase === 'day' || view.phase === 'defense' ? <IconSun size={18} /> : <IconMoon size={18} />}
        </div>
      )}
      <RulesModal open={rules} onClose={() => setRules(false)} />
      {canManage && onKick && onLeaveGame && onRestartRound && (
        <HostControls
          open={manage}
          view={view}
          onClose={() => setManage(false)}
          onKick={onKick}
          onLeaveGame={onLeaveGame}
          onRestartRound={onRestartRound}
        />
      )}
    </div>
  );
}
