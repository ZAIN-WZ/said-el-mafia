import { useEffect, useRef, useState } from 'react';
import type { GameView } from '../../game/types';
import { ROLES } from '../../game/roles';
import { PlayerChip } from '../../components/PlayerChip';
import { ReadyBar } from '../../components/ReadyBar';
import { TimerRing } from '../../components/TimerRing';
import { RoleThumb } from '../../components/RoleCard';
import { ElderRevealCard } from '../../components/ElderRevealCard';
import {
  IconBook,
  IconCheck,
  IconMute,
  IconSend,
  IconSkull,
  IconSun,
  IconUsers,
  IconVote,
} from '../../components/Icons';
import type { Act } from '../types';

export function DayScreen({ view, act }: { view: GameView; act: Act }) {
  const [text, setText] = useState('');
  const chatRef = useRef<HTMLDivElement | null>(null);
  const report = view.nightReport;
  const muted = view.me.muted;
  const dead = !view.me.alive;
  const mutedPlayer = view.players.find((p) => p.muted);

  useEffect(() => {
    if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [view.chat.length]);

  const send = () => {
    const t = text.trim();
    if (!t || muted || dead) return;
    act('chat', { text: t });
    setText('');
  };

  return (
    <div className="phase day-phase">
      <div className="day-head">
        <div>
          <span className="eyebrow"><IconSun size={15} /> النهار</span>
          <h1>نهار اليوم {view.day}</h1>
          <p>الفانوس مضاء، والمدينة تبحث عن الحقيقة.</p>
        </div>
        <div className="day-head-side">
          <span className="phase-orb day"><IconSun size={30} /></span>
          {view.timer && <TimerRing timer={view.timer} />}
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

      {view.me.canReveal && <ElderRevealCard onReveal={() => act('revealElder')} />}

      <section className="card-surface report-card">
        <header className="report-head">
          <h3><IconSkull size={18} /> نتيجة الليلة {report?.night ?? Math.max(1, view.night)}</h3>
        </header>
        {report ? (
          <>
            {report.deaths.length > 0 ? (
              <div className="death-list">
                {report.deaths.map((d) => (
                  <div key={d.playerId} className="death-row">
                    <span className="death-mark"><IconSkull size={20} /></span>
                    <div className="death-copy">
                      <b>{d.name}</b>
                      <span>
                        {d.cause === 'bodyguard' ? 'مات دفاعاً عن أحد اللاعبين' : d.cause === 'mafia' ? 'اغتيل في الليل' : 'قتل انتقاماً'}
                        {d.role && <> · {ROLES[d.role].name}</>}
                      </span>
                    </div>
                    {d.role && <RoleThumb role={d.role} />}
                  </div>
                ))}
              </div>
            ) : (
              <div className="peaceful">
                <span className="peaceful-icon"><IconCheck size={24} /></span>
                <div>
                  <b>{report.saved ? 'نجحت الحماية — لا وفيات' : 'ليلة هادئة'}</b>
                  <p>{report.saved ? 'أحبط أحد أدوار المدينة محاولة الاغتيال.' : 'لم يمت أحد هذه الليلة. استمروا في التحقيق.'}</p>
                </div>
              </div>
            )}
            {report.extra.length > 0 && (
              <ul className="report-extra">
                {report.extra.map((line, i) => <li key={i}>{line}</li>)}
              </ul>
            )}
            {report.mutedName && (
              <p className="report-muted"><IconMute size={15} /> {report.mutedName} سيُسكَّت طوال هذا النهار.</p>
            )}
          </>
        ) : (
          <div className="peaceful">
            <span className="peaceful-icon"><IconSun size={24} /></span>
            <div>
              <b>أول نهار</b>
              <p>لا توجد معلومات ليلية بعد. ابدأوا النقاش وتعرّفوا على بعضكم.</p>
            </div>
          </div>
        )}
      </section>

      <section className="card-surface chat-card">
        <header className="section-head tight">
          <div>
            <h3>دردشة النقاش</h3>
            <p>اختيارية — النقاش الصوتي في الغرفة هو الأساس.</p>
          </div>
          {muted && <span className="chat-locked"><IconMute size={15} /> مُسكَّت</span>}
        </header>
        <div className="chat-box" ref={chatRef}>
          {view.chat.length === 0 ? (
            <p className="chat-empty">لا رسائل بعد. ابدأ الحديث أو ناقشوا بصوتكم.</p>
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
            placeholder={dead ? 'أنت خارج اللعبة' : muted ? 'لا يمكنك الكتابة اليوم — أنت مُسكَّت' : 'اكتب رسالة للنقاش...'}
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

      {view.me.notes.length > 0 && (
        <details className="notes-panel">
          <summary><IconBook size={16} /> دفتر ملاحظاتك</summary>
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

      {dead ? (
        <div className="spectator-inline">
          <IconSkull size={18} />
          <span>أنت خارج اللعبة — تابع النقاش ولا تصوّت.</span>
        </div>
      ) : (
        <ReadyBar
          label="بدء التصويت"
          waitingLabel="بانتظار بقية اللاعبين"
          done={view.counts.dayReady}
          total={view.counts.dayTotal}
          acted={view.me.hasActed}
          onAct={() => act('dayReady')}
          hint={view.me.hasActed ? 'سيبدأ التصويت عندما يجهز الجميع' : 'اضغط عندما ينتهي النقاش'}
        />
      )}

      <div className="phase-footnote">
        <IconVote size={15} /> صوت شيخ الصالحين ×3 بعد كشفه العلني
        {view.settings.godfatherVariant === 'doubleVote' ? ' · صوت العراب المزدوج فعّال في النتيجة النهائية' : ''}
      </div>
    </div>
  );
}
