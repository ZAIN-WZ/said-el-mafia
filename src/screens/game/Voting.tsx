import { useEffect, useState } from 'react';
import type { GameView } from '../../game/types';
import { PlayerChip } from '../../components/PlayerChip';
import { ProgressPill } from '../../components/ReadyBar';
import { TimerRing } from '../../components/TimerRing';
import { ElderRevealCard } from '../../components/ElderRevealCard';
import { IconCheck, IconEye, IconLock, IconRefresh, IconScale, IconSkull, IconVote, IconX } from '../../components/Icons';
import type { Act } from '../types';

export function VotingScreen({ view, act }: { view: GameView; act: Act }) {
  const [selected, setSelected] = useState('');
  const dead = !view.me.alive;
  const voted = view.voteSubmitted;
  const myVote = view.myVote;
  const revote = view.voteRound > 1;
  const hidden = view.voteHidden;
  const myTarget = myVote && myVote !== 'skip' ? view.players.find((p) => p.id === myVote) : null;

  useEffect(() => {
    if (voted) {
      setSelected('');
      return;
    }
    setSelected(view.myPreviewVote || '');
  }, [view.myPreviewVote, voted]);

  const choose = (targetId: string) => {
    if (voted) return;
    setSelected(targetId);
    act('previewVote', { targetId });
  };

  const confirm = () => {
    if (!selected || voted) return;
    act('vote', { targetId: selected });
  };

  const eligible = view.players.filter((p) => p.alive);

  if (dead) {
    return (
      <div className="phase voting-phase">
        <VotingHeader view={view} />
        <RevoteBanner view={view} />
        <div className="spectator card-surface">
          <span className="spectator-icon"><IconSkull size={34} /></span>
          <h2>أنت خارج اللعبة</h2>
          <p>لا يمكنك التصويت، لكن المعاينة الحية متاحة للجميع حتى إعلان النتيجة.</p>
          <ProgressPill done={view.counts.votes} total={view.counts.voteTotal} label="أصوات مؤكدة" />
        </div>
        <LiveVotePanel view={view} />
      </div>
    );
  }

  return (
    <div className="phase voting-phase">
      <VotingHeader view={view} />

      {view.me.canReveal && <ElderRevealCard onReveal={() => act('revealElder')} />}

      <RevoteBanner view={view} />

      <div className="vote-rules">
        {hidden ? (
          <span><IconEye size={16} /> اختيارك يرفع العداد فقط، بلا كشف اسمك</span>
        ) : (
          <span><IconEye size={16} /> التصويت ظاهر — اختيارك يظهر باسمك للجميع</span>
        )}
        <span><IconLock size={16} /> التأكيد فقط يقفل الصوت ويمنع تغييره</span>
        <span><IconScale size={16} /> الأعداد بعدد اللاعبين، والنتيجة النهائية بأوزان الأدوار</span>
      </div>

      {voted ? (
        <div className="card-surface vote-done">
          <span className="done-check"><IconCheck size={28} /></span>
          <h2>تم تسجيل صوتك</h2>
          <p>
            {myTarget ? <>اخترت <b>{myTarget.name}</b>.</> : myVote === 'skip' ? 'اخترت الامتناع عن التصويت.' : ''}
            {' '}صوتك مقفل ولا يمكنك تغييره الآن.
          </p>
          <ProgressPill done={view.counts.votes} total={view.counts.voteTotal} label="أصوات مؤكدة" />
          <p className="mini-note">ستُعلن النتيجة فور تأكيد جميع الأحياء. المعاينة الحية تتحدث الآن.</p>
        </div>
      ) : (
        <section className="card-surface vote-card">
          <header className="section-head">
            <div>
              <h3><IconVote size={18} /> {revote ? 'راجع صوتك السابق' : 'اختر المشتبه به'}</h3>
              <p>
                {revote
                  ? 'صوتك السابق محدد مسبقاً. يمكنك الإبقاء عليه أو اختيار لاعب آخر ثم التأكيد.'
                  : 'اضغط على اللاعب ليُسجَّل اختيارك في المعاينة العامة، ثم أكّد لتثبيته.'}
              </p>
            </div>
          </header>
          <div className="target-grid">
            {eligible.map((p) => {
              const self = p.id === view.me.id;
              const disabled = self && !view.settings.allowSelfVote;
              return (
                <PlayerChip
                  key={p.id}
                  player={p}
                  isMe={self}
                  selected={selected === p.id}
                  disabled={disabled}
                  note={disabled ? 'التصويت للنفس غير مسموح' : undefined}
                  onClick={() => { if (!disabled) choose(p.id); }}
                />
              );
            })}
          </div>
          <button
            type="button"
            className={`vote-skip-choice ${selected === 'skip' ? 'is-selected' : ''}`}
            onClick={() => choose('skip')}
          >
            <IconX size={16} />
            <span>امتناع عن التصويت</span>
            {selected === 'skip' && <em>اختيار مبدئي</em>}
          </button>
          <div className="vote-actions">
            <button type="button" className="btn btn-primary btn-lg" disabled={!selected} onClick={confirm}>
              {selected === 'skip' ? 'تأكيد الامتناع' : 'تأكيد الصوت نهائياً'}
            </button>
          </div>
          <p className="vote-selection">
            {selected === 'skip'
              ? 'اختيارك الحالي: امتناع — لم يُقفل بعد.'
              : selected
                ? `اختيارك الحالي: ${view.players.find((p) => p.id === selected)?.name || '—'} — لم يُقفل بعد.`
                : 'لم تختر بعد. الضغط على اسم يسجّل معاينة فورية للجميع.'}
          </p>
        </section>
      )}

      <LiveVotePanel view={view} />

      <ProgressPill done={view.counts.votes} total={view.counts.voteTotal} label="أصوات مؤكدة" />
      <p className="phase-footnote">
        <IconRefresh size={15} /> عند التعادل يدافع أصحاب أعلى الأصوات ثم تُعاد جولة التصويت. من يبقى صاحب أعلى الأصوات مرتين يُقصى، والتعادل المتكرر يستمر بالدفاع حتى ينفرد أحدهم.
        {view.settings.godfatherVariant === 'doubleVote'
          ? ' · صوت العراب المزدوج فعّال، ولذلك التصويت مخفي إلزامياً.'
          : ''}
      </p>
    </div>
  );
}

function VotingHeader({ view }: { view: GameView }) {
  const revote = view.voteRound > 1;
  return (
    <div className="day-head">
      <div>
        <span className="eyebrow"><IconVote size={15} /> التصويت</span>
        <h1>{revote ? 'إعادة التصويت بعد الدفاع' : 'من يخرج من المدينة؟'}</h1>
        <p>
          نهار اليوم {view.day}
          {revote ? ` · الجولة ${view.voteRound}` : ' · الأصوات تُحسب الآن'}.
        </p>
      </div>
      <div className="day-head-side">
        <span className="phase-orb vote"><IconVote size={28} /></span>
        {view.timer && <TimerRing timer={view.timer} />}
      </div>
    </div>
  );
}

function RevoteBanner({ view }: { view: GameView }) {
  if (view.voteRound <= 1) return null;
  const previous = view.myVote || view.myPreviewVote;
  const previousName = previous === 'skip'
    ? 'امتناع'
    : previous
      ? view.players.find((p) => p.id === previous)?.name
      : undefined;
  return (
    <section className="runoff-banner revote-banner">
      <span className="runoff-icon"><IconRefresh size={22} /></span>
      <div>
        <b>جولة إعادة تصويت بعد الدفاع</b>
        <p>
          {previousName
            ? <>صوتك السابق — <strong>{previousName}</strong> — محدد مسبقاً. يمكنك تغييره قبل التأكيد.</>
            : 'اختيارات اللاعبين السابقة محفوظة كاختيار افتراضي، ويمكن لكل لاعب تغييرها قبل التأكيد.'}
        </p>
      </div>
    </section>
  );
}

function LiveVotePanel({ view }: { view: GameView }) {
  const max = Math.max(1, ...view.liveVotes.map((v) => v.total));
  const hidden = view.voteHidden;
  return (
    <section className="card-surface live-vote-card">
      <header className="section-head tight">
        <div>
          <h3><IconEye size={18} /> معاينة حية للأصوات</h3>
          <p>
            {hidden
              ? 'تظهر الأعداد فقط — لا يُكشف لمن صوّت أي لاعب، ولا حتى بعد انتهاء التصويت.'
              : 'التصويت ظاهر: تظهر أسماء المصوّتين وأصحاب الاختيارات المبدئية.'}
          </p>
        </div>
        <span className="live-badge"><i /> مباشر</span>
      </header>

      {view.liveVotes.length === 0 ? (
        <p className="muted-text live-empty">لم يختر أحد بعد. أول ضغطة على اسم ستظهر هنا فوراً.</p>
      ) : (
        <div className="live-vote-list" aria-live="polite">
          {view.liveVotes.map((row) => (
            <div key={row.targetId} className={`live-vote-row ${row.targetId === 'skip' ? 'is-skip' : ''}`}>
              <div className="live-vote-top">
                <span className="live-vote-name">{row.name}</span>
                <b className="live-vote-count">{row.total}</b>
              </div>
              <div className="live-vote-bar">
                <span style={{ width: `${Math.max(4, (row.total / max) * 100)}%` }} />
              </div>
              {!hidden && (row.voters?.length || row.previewers?.length) ? (
                <div className="live-voter-names">
                  {!!row.voters?.length && (
                    <span className="voter-line confirmed">
                      <IconLock size={12} /> مؤكد: {row.voters.join('، ')}
                    </span>
                  )}
                  {!!row.previewers?.length && (
                    <span className="voter-line provisional">
                      <i /> يختار: {row.previewers.join('، ')}
                    </span>
                  )}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}

      <div className="live-vote-foot">
        <span><IconLock size={13} /> مؤكد: <b>{view.counts.votes}</b></span>
        <span><i /> قيد الاختيار: <b>{view.counts.previewVotes}</b></span>
      </div>
      <p className="mini-note">
        {hidden
          ? 'الأعداد هنا بعدد اللاعبين وليس بأوزان الأصوات، ولا تُعرض أسماء المصوّتين.'
          : 'الأسماء تُعرض كما اختارها اللاعبون؛ والنتيجة النهائية تُحسب بأوزان الأدوار.'}
      </p>
    </section>
  );
}
