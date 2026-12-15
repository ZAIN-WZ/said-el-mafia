import type { GameView } from '../../game/types';
import { ROLES } from '../../game/roles';
import { PlayerChip } from '../../components/PlayerChip';
import { ReadyBar } from '../../components/ReadyBar';
import { RoleThumb } from '../../components/RoleCard';
import { IconCheck, IconLock, IconSkull, IconVote, IconX } from '../../components/Icons';
import type { Act } from '../types';

export function VoteResultScreen({ view, act }: { view: GameView; act: Act }) {
  const report = view.voteReport;
  const dead = !view.me.alive;
  if (!report) {
    return <div className="phase"><p className="muted-text">جاري احتساب الأصوات...</p></div>;
  }
  const max = Math.max(1, ...report.tally.map((t) => t.votes), report.skipped);

  return (
    <div className="phase result-phase">
      <div className="day-head">
        <div>
          <span className="eyebrow"><IconVote size={15} /> نتيجة التصويت</span>
          <h1>{report.eliminated ? 'صوت المدينة حسم' : 'لا إقصاء اليوم'}</h1>
          <p>
            نهار اليوم {report.day}
            {report.revote ? ` · إعادة التصويت ${report.round}` : ''}
            {' '}· {report.skipped} امتناع
          </p>
        </div>
        <span className={`phase-orb ${report.eliminated ? 'death' : 'calm'}`}>
          {report.eliminated ? <IconSkull size={30} /> : <IconX size={30} />}
        </span>
      </div>

      <section className="card-surface tally-card">
        <h3>توزيع الأصوات</h3>
        <div className="tally-list">
          {report.tally.length === 0 && <p className="muted-text">كل الأصوات كانت امتناعاً.</p>}
          {report.tally.map((t) => {
            const isEliminated = report.eliminated?.id === t.targetId;
            return (
              <div key={t.targetId} className={`tally-row ${isEliminated ? 'is-eliminated' : ''}`}>
                <div className="tally-top">
                  <span className="tally-name">
                    {t.name}
                    {isEliminated && <em>أُقصي</em>}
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
          {report.skipped > 0 && (
            <div className="tally-row skipped">
              <div className="tally-top">
                <span className="tally-name">امتناع</span>
                <b className="tally-count">{report.skipped}</b>
              </div>
              <div className="tally-bar"><span style={{ width: `${Math.max(4, (report.skipped / max) * 100)}%` }} /></div>
              {report.skippedNames && report.skippedNames.length > 0 && (
                <p className="tally-voters"><IconLock size={12} /> امتنع: {report.skippedNames.join('، ')}</p>
              )}
            </div>
          )}
        </div>
        <p className="mini-note">
          {view.voteHidden
            ? 'لا تُكشف هوية المصوّتين — تُعرض الأعداد النهائية فقط.'
            : 'التصويت ظاهر، لذلك تُعرض أسماء المصوّتين مع النتيجة.'}
        </p>

        {report.eliminated && (
          <div className="result-note tie">
            <IconSkull size={20} />
            <div>
              <b>أُقصي بعد بقائه صاحب أعلى الأصوات</b>
              <p>دافع عن نفسه، ثم بقي صاحب أعلى الأصوات في إعادة التصويت، فحُسم إقصاؤه.</p>
            </div>
          </div>
        )}
        {report.noElimination && (
          <div className="result-note">
            <IconCheck size={20} />
            <div>
              <b>لا إقصاء</b>
              <p>لم يسجّل الأحياء أصواتاً كافية لإقصاء أحد في هذه الجولة.</p>
            </div>
          </div>
        )}
      </section>

      {report.eliminated && (
        <section className="card-surface eliminated-card">
          <div className="eliminated-portrait">
            {report.eliminated.role
              ? <RoleThumb role={report.eliminated.role} />
              : <span className="unknown-role"><IconSkull size={28} /></span>}
          </div>
          <div>
            <span className="eyebrow">خرج من المدينة</span>
            <h2>{report.eliminated.name}</h2>
            <p>{report.eliminated.role ? `كان دوره: ${ROLES[report.eliminated.role].name}` : 'دوره ما زال مخفياً.'}</p>
          </div>
        </section>
      )}

      <details className="players-details">
        <summary>حالة اللاعبين</summary>
        <div className="player-list compact-grid">
          {view.players.map((p) => (
            <PlayerChip key={p.id} player={p} isMe={p.id === view.me.id} compact />
          ))}
        </div>
      </details>

      {dead ? (
        <div className="spectator-inline">
          <IconSkull size={18} />
          <span>أنت خارج اللعبة — بانتظار بدء الليل.</span>
        </div>
      ) : (
        <ReadyBar
          label="بدء الليل"
          waitingLabel="بانتظار بقية اللاعبين"
          done={view.counts.resultReady}
          total={view.counts.resultTotal}
          acted={view.me.hasActed}
          onAct={() => act('continue')}
          hint={view.me.hasActed ? 'سيبدأ الليل عندما يجهز الجميع' : 'أكد استعدادك للّيل التالي'}
        />
      )}
    </div>
  );
}
