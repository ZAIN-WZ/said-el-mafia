import { useEffect, useRef, useState } from 'react';
import type { GameView } from '../../game/types';
import { PlayerChip } from '../../components/PlayerChip';
import { ReadyBar } from '../../components/ReadyBar';
import { IconCheck, IconLock, IconMute, IconRefresh, IconSend, IconShield, IconSkull, IconUsers } from '../../components/Icons';
import type { Act } from '../types';

export function DefenseScreen({ view, act }: { view: GameView; act: Act }) {
  const [text, setText] = useState('');
  const chatRef = useRef<HTMLDivElement | null>(null);
  const muted = view.me.muted;
  const dead = !view.me.alive;
  const mutedPlayer = view.players.find((p) => p.muted);
  const defense = view.defense;

  useEffect(() => {
    if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [view.chat.length]);

  const send = () => {
    const t = text.trim();
    if (!t || muted || dead) return;
    act('chat', { text: t });
    setText('');
  };

  if (!defense) {
    return (
      <div className="phase defense-phase">
        <p className="muted-text">جاري تجهيز مرحلة الدفاع...</p>
      </div>
    );
  }

  const tally = defense.tally;
  const max = Math.max(1, ...tally.map((t) => t.votes), defense.skipped);
  const candidateIds = new Set(defense.candidates.map((c) => c.id));
  const names = defense.candidates.map((c) => c.name).join('، ');
  const repeatedTie = defense.candidates.length > 1;

  return (
    <div className="phase defense-phase">
      <div className="day-head">
        <div>
          <span className="eyebrow"><IconShield size={15} /> مرحلة الدفاع</span>
          <h1>الدفاع عن النفس</h1>
          <p>نهار اليوم {view.day} · جولة الدفاع {defense.round}</p>
        </div>
        <div className="day-head-side">
          <span className="phase-orb defense"><IconShield size={28} /></span>
        </div>
      </div>

      {muted && (
        <div className="mute-banner personal">
          <span className="mute-icon"><IconMute size={26} /></span>
          <div>
            <b>أنت مُسكَّت اليوم</b>
            <p>لا يمكنك الكلام أو الكتابة في الدردشة حتى حلول الليل.</p>
          </div>
        </div>
      )}
      {!muted && mutedPlayer && (
        <div className="mute-banner">
          <span className="mute-icon"><IconMute size={22} /></span>
          <div>
            <b>{mutedPlayer.name} مُسكَّت اليوم</b>
            <p>مافيا التسكيت أغلقت فمه حتى الليل.</p>
          </div>
        </div>
      )}

      <section className="card-surface defense-hero">
        <header className="section-head tight">
          <div>
            <h3><IconShield size={18} /> {repeatedTie ? 'المدافعون عن أنفسهم' : 'المدافع عن نفسه'}</h3>
            <p>
              {repeatedTie
                ? 'تعادل أعلى الأصوات، لذلك يدافع كل من في القائمة. بعد الدفاع يعيد الجميع التصويت.'
                : 'صاحب أعلى الأصوات يدافع الآن. بعد الدفاع يعيد الجميع التصويت.'}
            </p>
          </div>
          <span className="defense-round-badge">دفاع {defense.round}</span>
        </header>

        <div className="defense-candidates">
          {defense.candidates.map((c) => {
            const player = view.players.find((p) => p.id === c.id);
            const votes = tally.find((t) => t.targetId === c.id)?.votes || 0;
            const isMe = c.id === view.me.id;
            return (
              <div key={c.id} className={`defense-candidate ${isMe ? 'is-me' : ''}`}>
                <span className="defense-candidate-seat">#{player?.seat ?? '—'}</span>
                <div className="defense-candidate-copy">
                  <b>{c.name}{isMe && <em> (أنت)</em>}</b>
                  <small>{votes} صوت في الجولة السابقة</small>
                </div>
                <span className="defense-candidate-badge"><IconShield size={14} /> يدافع</span>
              </div>
            );
          })}
        </div>

        <p className="defense-instruction">
          {repeatedTie
            ? <>على <strong>{names}</strong> تقديم دفاعهم في الدردشة أدناه. إذا تكرر نفس التعادل تستمر جولات الدفاع حتى ينفرد شخص واحد بأعلى الأصوات.</>
            : <>على <strong>{names}</strong> تقديم دفاعه في الدردشة أدناه. إذا بقي صاحب أعلى الأصوات مرة أخرى في إعادة التصويت، يُقصى.</>}
          {' '}التصويت السابق محفوظ كاختيار افتراضي لكل لاعب، ويمكنه تغييره قبل التأكيد.
        </p>
      </section>

      <section className="card-surface tally-card defense-tally">
        <h3>نتيجة الجولة التي أدت إلى الدفاع</h3>
        <div className="tally-list">
          {tally.length === 0 && <p className="muted-text">كل الأصوات كانت امتناعاً.</p>}
          {tally.map((t) => {
            const isDefender = candidateIds.has(t.targetId);
            return (
              <div key={t.targetId} className={`tally-row ${isDefender ? 'is-defender' : ''}`}>
                <div className="tally-top">
                  <span className="tally-name">
                    {t.name}
                    {isDefender && <em>دفاع</em>}
                  </span>
                  <b className="tally-count">{t.votes} صوت</b>
                </div>
                <div className="tally-bar"><span style={{ width: `${Math.max(4, (t.votes / max) * 100)}%` }} /></div>
                {t.voters && t.voters.length > 0 && (
                  <p className="tally-voters"><IconLock size={12} /> صوّت له: {t.voters.join('، ')}</p>
                )}
              </div>
            );
          })}
          {defense.skipped > 0 && (
            <div className="tally-row skipped">
              <div className="tally-top">
                <span className="tally-name">امتناع</span>
                <b className="tally-count">{defense.skipped}</b>
              </div>
              <div className="tally-bar"><span style={{ width: `${Math.max(4, (defense.skipped / max) * 100)}%` }} /></div>
              {defense.skippedNames && defense.skippedNames.length > 0 && (
                <p className="tally-voters"><IconLock size={12} /> امتنع: {defense.skippedNames.join('، ')}</p>
              )}
            </div>
          )}
        </div>
        <p className="mini-note">
          {view.voteHidden
            ? 'النتيجة تعرض الأعداد فقط — هوية المصوّتين مخفية.'
            : 'النتيجة تعرض الأعداد وأسماء المصوّتين لأن التصويت ظاهر.'}
        </p>
      </section>

      <section className="card-surface chat-card defense-chat">
        <header className="section-head tight">
          <div>
            <h3>دردشة الدفاع</h3>
            <p>المدافعون يشرحون موقفهم هنا. النقاش الصوتي في الغرفة هو الأساس.</p>
          </div>
          {muted && <span className="chat-locked"><IconMute size={15} /> مُسكَّت</span>}
        </header>
        <div className="chat-box" ref={chatRef}>
          {view.chat.length === 0 ? (
            <p className="chat-empty">لا رسائل بعد. ابدأ الدفاع أو ناقشوا بصوتكم.</p>
          ) : view.chat.map((m) => (
            <div key={m.id} className={`chat-msg ${m.playerId === view.me.id ? 'is-me' : ''}`}>
              <span className="chat-author">{m.name}</span>
              <span className="chat-text">{m.text}</span>
              <time>{new Date(m.ts).toLocaleTimeString('ar', { hour: '2-digit', minute: '2-digit' })}</time>
            </div>
          ))}
        </div>
        <div className={`chat-input ${muted || dead ? 'is-disabled' : ''}`}>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') send(); }}
            placeholder={dead ? 'أنت خارج اللعبة' : muted ? 'لا يمكنك الكتابة اليوم — أنت مُسكَّت' : 'اكتب دفاعك أو تعليقك...'}
            disabled={muted || dead}
            maxLength={240}
          />
          <button type="button" className="btn btn-primary" onClick={send} disabled={muted || dead || !text.trim()} aria-label="إرسال">
            <IconSend size={18} />
          </button>
        </div>
      </section>

      <details className="players-details">
        <summary><IconUsers size={16} /> اللاعبون ({view.counts.alive} أحياء)</summary>
        <div className="player-list compact-grid">
          {view.players.map((p) => (
            <PlayerChip key={p.id} player={p} isMe={p.id === view.me.id} compact />
          ))}
        </div>
      </details>

      {dead ? (
        <div className="spectator-inline">
          <IconSkull size={18} />
          <span>أنت خارج اللعبة — تابع الدفاع ولا تصوّت.</span>
        </div>
      ) : (
        <ReadyBar
          label="بدء إعادة التصويت"
          waitingLabel="بانتظار بقية اللاعبين"
          done={view.counts.defenseReady}
          total={view.counts.defenseTotal}
          acted={view.me.hasActed}
          onAct={() => act('defenseReady')}
          hint={view.me.hasActed ? 'ستبدأ إعادة التصويت عندما يجهز الجميع' : 'اضغط عندما ينتهي الدفاع'}
        />
      )}

      <p className="phase-footnote">
        <IconRefresh size={15} /> التصويت السابق هو الاختيار الافتراضي في الإعادة، ويمكن تغييره قبل التأكيد.
        {' '}إذا تكرر التعادل بين نفس اللاعبين تستمر جولات الدفاع حتى ينفرد أحدهم.
        {' '}من يبقى صاحب أعلى الأصوات مرتين يُقصى.
      </p>
      <p className="phase-footnote subtle">
        <IconCheck size={14} /> لا يُقصى أحد في هذه المرحلة؛ الإقصاء يحدث فقط بعد إعادة التصويت.
      </p>
    </div>
  );
}
