import { useEffect, useState } from 'react';
import type { GameView, RoleId } from '../../game/types';
import { ROLES } from '../../game/roles';
import { PlayerChip } from '../../components/PlayerChip';
import { RoleThumb } from '../../components/RoleCard';
import { ProgressPill, ReadyBar } from '../../components/ReadyBar';
import { IconBook, IconCheck, IconCrown, IconMoon, IconSkull, IconTarget, IconX } from '../../components/Icons';
import type { Act } from '../types';

export function NightScreen({ view, act }: { view: GameView; act: Act }) {
  const prompt = view.prompt;
  const [selected, setSelected] = useState<string>('');
  const [killTarget, setKillTarget] = useState<string>('');
  const [noKill, setNoKill] = useState(false);

  useEffect(() => {
    setSelected('');
    setKillTarget('');
    setNoKill(false);
  }, [view.night, prompt?.kind, view.me.id]);

  if (!view.me.alive) {
    return (
      <div className="phase night-phase">
        <NightHeader view={view} />
        <div className="spectator card-surface">
          <span className="spectator-icon"><IconSkull size={34} /></span>
          <h2>أنت خارج اللعبة</h2>
          <p>راقب الليل بصمت وانتظر الصباح.</p>
          <ProgressPill done={view.counts.nightDone} total={view.counts.nightTotal} label="أنهوا إجراءاتهم" />
        </div>
      </div>
    );
  }

  if (!prompt) {
    return (
      <div className="phase night-phase">
        <NightHeader view={view} />
        <p className="muted-text">جاري تجهيز الليل...</p>
      </div>
    );
  }

  const role = view.me.role;
  const def = role ? ROLES[role] : null;
  const isMafia = view.me.team === 'mafia';
  const mates = view.players.filter((p) => p.id !== view.me.id && p.team === 'mafia');
  const isBet = prompt.kind === 'bet';
  const killVote = prompt.killVote;
  const canDeclineKill = prompt.kind === 'kill' || !!killVote;
  const mainReady = prompt.kind === 'none'
    ? true
    : prompt.kind === 'kill'
      ? !!selected || (canDeclineKill && noKill)
      : !!selected;
  const killReady = !killVote || !!killTarget || noKill;
  const canSubmit = mainReady && killReady;

  const killOrder = view.settings.killOrder?.length
    ? view.settings.killOrder
    : (['mafia', 'mafia_leader', 'spy', 'mute_mafia'] as RoleId[]);
  const aliveMafiaTeam = view.players.filter((p) => p.team === 'mafia' && p.alive);
  const authorityRole = killOrder.find((r) => aliveMafiaTeam.some((p) => p.role === r));
  const godfatherAlive = aliveMafiaTeam.some((p) => p.role === 'mafia_leader');
  const authorityNames = authorityRole
    ? aliveMafiaTeam.filter((p) => p.role === authorityRole).map((p) => p.name).join('، ')
    : '';

  const submit = () => {
    if (prompt.kind !== 'none' && !selected && !(prompt.kind === 'kill' && noKill)) return;
    if (killVote && !killTarget && !noKill) return;
    act('nightAction', {
      action: {
        kind: prompt.kind,
        targetId: selected || undefined,
        killTargetId: killTarget || undefined,
        noKill: canDeclineKill && noKill && !killTarget ? true : undefined,
      },
    });
  };

  const postponeBet = () => {
    act('nightAction', { action: { kind: 'none' } });
  };

  return (
    <div className="phase night-phase">
      <NightHeader view={view} />

      <div className="night-role-row">
        {role && <RoleThumb role={role} />}
        <div>
          <span className="eyebrow">دورك هذه الليلة</span>
          <h2>{def?.name}</h2>
          <p>{def?.tagline}</p>
        </div>
        <span className={`night-status ${prompt.submitted ? 'done' : ''}`}>
          {prompt.submitted ? <><IconCheck size={15} /> تم</> : 'بانتظارك'}
        </span>
      </div>

      <section className={`card-surface action-card ${prompt.submitted ? 'is-done' : ''}`}>
        <div className="action-head">
          <h3><IconTarget size={18} /> {prompt.title}</h3>
          <span className="action-count" dir="ltr">{view.counts.nightDone} / {view.counts.nightTotal}</span>
        </div>
        <p className="action-hint">{prompt.hint}</p>

        {prompt.submitted ? (
          <div className="done-panel">
            <span className="done-check"><IconCheck size={26} /></span>
            <div>
              <b>تم إرسال إجراءك</b>
              <span>لا يمكنك تغييره الآن. بانتظار بقية اللاعبين.</span>
            </div>
          </div>
        ) : (
          <>
            {prompt.kind !== 'none' && (
              <>
                {prompt.targets.length > 0 ? (
                  <div className="target-grid">
                    {prompt.targets.map((t) => (
                      <PlayerChip
                        key={t.id}
                        player={view.players.find((p) => p.id === t.id)!}
                        selected={selected === t.id}
                        disabled={t.disabled}
                        note={t.reason}
                        onClick={() => {
                          if (t.disabled) return;
                          setSelected(t.id);
                          setNoKill(false);
                        }}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="muted-text">لا يوجد هدف متاح لهذا الإجراء.</p>
                )}

                {prompt.kind === 'kill' && (
                  <button
                    type="button"
                    className={`no-kill-choice ${noKill ? 'is-selected' : ''}`}
                    onClick={() => {
                      setNoKill((v) => !v);
                      setSelected('');
                    }}
                  >
                    <IconX size={16} />
                    <span>لا قتل هذه الليلة</span>
                    <em>تمرّ الليلة بسلام من جهة المافيا</em>
                  </button>
                )}

                {isBet && (
                  <button
                    type="button"
                    className="no-kill-choice"
                    onClick={postponeBet}
                  >
                    <IconX size={16} />
                    <span>تأجيل الرهان</span>
                    <em>يمكنك المراهنة في أي ليلة لاحقة</em>
                  </button>
                )}
              </>
            )}

            {!killVote && prompt.kind === 'none' && (
              view.me.betTarget ? (
                <div className="bet-locked">
                  <span className="eyebrow">رهانك السري</span>
                  <b>{view.me.betTarget.name}</b>
                  <p>إذا أُقصي هذا اللاعب بتصويت المدينة وأنت حي، تفوز فوراً. لا يمكن تغيير الرهان.</p>
                </div>
              ) : (
                <p className="action-hint no-action">
                  لا تملك إجراءً ليلياً — تابع المدينة بصمت، وأكّد جاهزيتك من الزر أدناه.
                </p>
              )
            )}

            {killVote && (
              <div className="kill-vote-block">
                <h4><IconSkull size={16} /> {killVote.title}</h4>
                <p className="action-hint">{killVote.hint}</p>
                <div className="target-grid">
                  {killVote.targets.map((t) => (
                    <PlayerChip
                      key={t.id}
                      player={view.players.find((p) => p.id === t.id)!}
                      selected={killTarget === t.id}
                      onClick={() => {
                        setKillTarget(t.id);
                        setNoKill(false);
                      }}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  className={`no-kill-choice ${noKill ? 'is-selected' : ''}`}
                  onClick={() => {
                    setNoKill((v) => !v);
                    setKillTarget('');
                  }}
                >
                  <IconX size={16} />
                  <span>لا قتل هذه الليلة</span>
                  <em>اختيار مستقل عن إجرائك الأساسي</em>
                </button>
              </div>
            )}

            {(prompt.kind !== 'none' || killVote) && (
              <button type="button" className="btn btn-primary btn-block" disabled={!canSubmit} onClick={submit}>
                تأكيد الإجراء
              </button>
            )}
          </>
        )}
      </section>

      <ProgressPill done={view.counts.nightDone} total={view.counts.nightTotal} label="أنهوا إجراءاتهم" />

      {isMafia && mates.length > 0 && (
        <section className="team-panel compact">
          <h3><IconCrown size={16} /> فريق المافيا</h3>
          <div className="team-list">
            {mates.map((mate) => (
              <div key={mate.id} className="team-mate">
                {mate.role && <RoleThumb role={mate.role} />}
                <div>
                  <b>{mate.name}</b>
                  <small>{mate.role ? ROLES[mate.role].name : ''}</small>
                </div>
                {(view.settings.killMode === 'chain' && mate.alive && mate.role === authorityRole) ||
                (view.settings.killMode === 'godfather' && godfatherAlive && mate.role === 'mafia_leader') ? (
                  <span className="kill-badge">القرار</span>
                ) : null}
                <span className={`alive-dot ${mate.alive ? '' : 'dead'}`} />
              </div>
            ))}
          </div>
          <p className="mini-note">
            {view.settings.killMode === 'godfather'
              ? godfatherAlive
                ? 'العراب يصدر قرار الاغتيال وحده، وقدراتكم الخاصة تبقى فعّالة. يمكنه اختيار عدم القتل.'
                : 'سقط العراب، والقرار الآن بتصويت جميع أفراد المافيا مع احتفاظ كل دور بقدرته الخاصة.'
              : view.settings.killMode === 'roles'
                ? 'صوت واحد لكل دور مافيا، وعند تعدد أفراد الدور يُحسم صوتهم بالأغلبية. قدراتكم الخاصة تبقى فعّالة.'
                : authorityRole
                  ? ROLES[authorityRole].action === 'kill'
                    ? `قرار الاغتيال الآن بيد ${ROLES[authorityRole].name}${authorityNames ? ` (${authorityNames})` : ''}. التسلسل: ${killOrder.map((r) => ROLES[r].name).join(' ← ')}.`
                    : `قرار الاغتيال الآن بيد ${ROLES[authorityRole].name}${authorityNames ? ` (${authorityNames})` : ''} مع احتفاظه بدوره الأساسي. التسلسل: ${killOrder.map((r) => ROLES[r].name).join(' ← ')}.`
                  : 'لا يوجد فرد مافيا حيّ.'}
          </p>
        </section>
      )}

      {prompt.kind === 'none' && !killVote && !prompt.submitted && (
        <ReadyBar
          label="أنهيت الليلة"
          waitingLabel="بانتظار بقية اللاعبين"
          done={view.counts.nightDone}
          total={view.counts.nightTotal}
          acted={false}
          onAct={() => act('nightAction', { action: { kind: 'none' } })}
          hint="لا تملك إجراءً ليلياً — أكّد جاهزيتك"
        />
      )}

      {view.me.notes.length > 0 && (
        <details className="notes-panel">
          <summary><IconBook size={16} /> دفتر ملاحظاتك ({view.me.notes.length})</summary>
          <div className="notes-list">
            {view.me.notes.map((note) => (
              <div key={note.id} className={`note note-${note.kind}`}>
                <span className="note-day">ليلة {note.day}</span>
                <p>{note.text}</p>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

function NightHeader({ view }: { view: GameView }) {
  return (
    <div className="night-head">
      <div>
        <span className="eyebrow"><IconMoon size={15} /> الليل</span>
        <h1>الليلة {view.night}</h1>
        <p>الظلام يغطي المدينة. كل دور يتحرك الآن بصمت.</p>
      </div>
      <span className="phase-orb night"><IconMoon size={30} /></span>
    </div>
  );
}
