import { useState } from 'react';
import type { GameView } from '../game/types';
import { Modal } from './Modal';
import { PlayerChip } from './PlayerChip';
import { IconCrown, IconLock, IconLogout, IconRefresh, IconShield, IconUsers, IconX } from './Icons';

interface Props {
  open: boolean;
  view: GameView;
  onClose: () => void;
  onKick: (playerId: string) => void;
  onLeaveGame: () => void;
  onRestartRound: () => void;
}

/**
 * لوحة إدارة المضيف أثناء اللعب: طرد اللاعبين في النهار ومغادرة اللعب كمدير.
 * تبقى متاحة حتى بعد مغادرة المضيف للعب أو إقصائه.
 */
export function HostControls({ open, view, onClose, onKick, onLeaveGame, onRestartRound }: Props) {
  const [pendingKick, setPendingKick] = useState<string | null>(null);
  const [leaveConfirm, setLeaveConfirm] = useState(false);
  const [restartConfirm, setRestartConfirm] = useState(false);
  const canKick = view.phase === 'day' || view.phase === 'voting' || view.phase === 'defense' || view.phase === 'vote_result';
  const targets = view.players.filter((p) => p.id !== view.me.id && !p.left);
  const leaving = view.me.left;

  const close = () => {
    setPendingKick(null);
    setLeaveConfirm(false);
    setRestartConfirm(false);
    onClose();
  };

  const confirmRestart = () => {
    onRestartRound();
    setRestartConfirm(false);
    onClose();
  };

  const confirmKick = (playerId: string) => {
    onKick(playerId);
    setPendingKick(null);
  };

  return (
    <Modal open={open} onClose={close} title="إدارة الغرفة" wide>
      <div className="host-controls">
        <div className="manage-note">
          <IconShield size={18} />
          <p>
            {canKick
              ? 'الطرد متاح في النهار فقط. اللعبة تستمر بعد الطرد، ولا يعود المطرود قبل نهاية الجولة. استخدمه عند الإساءة أو تعطيل النقاش.'
              : 'الطرد متاح في النهار فقط. يمكنك الآن مغادرة اللعب كمدير، وسيُفتح الطرد عند حلول النهار.'}
          </p>
        </div>

        <section>
          <h3 className="manage-title"><IconUsers size={17} /> اللاعبون ({targets.length})</h3>
          {!canKick ? (
            <p className="manage-locked"><IconLock size={16} /> الطرد مغلق الآن — اللعبة في مرحلة غير نهارية.</p>
          ) : targets.length === 0 ? (
            <p className="muted-text">لا يوجد لاعبون آخرون في الغرفة.</p>
          ) : (
            <div className="manage-list">
              {targets.map((p) => (
                <div key={p.id} className="manage-row">
                  <PlayerChip player={p} compact />
                  <div className="manage-row-action">
                    {pendingKick === p.id ? (
                      <div className="kick-confirm">
                        <span>طرد {p.name}؟</span>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => confirmKick(p.id)}>
                          تأكيد الطرد
                        </button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPendingKick(null)}>
                          إلغاء
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm kick-inline"
                        onClick={() => setPendingKick(p.id)}
                        title={`طرد ${p.name}`}
                      >
                        <IconX size={15} /> طرد
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="leave-game-box restart-round-box">
          <h3 className="manage-title"><IconRefresh size={17} /> إعادة الجولة من البداية</h3>
          {restartConfirm ? (
            <div className="leave-confirm restart-confirm">
              <p>
                سيُعاد توزيع الأدوار وتبدأ الجولة من شاشة كشف الدور بنفس اللاعبين.
                الطرد السابق يبقى خارج الغرفة، وتُصفَّر أدوار هذه الجولة.
              </p>
              <div className="leave-actions">
                <button type="button" className="btn btn-danger btn-sm" onClick={confirmRestart}>
                  نعم، أعد الجولة الآن
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRestartConfirm(false)}>
                  إلغاء
                </button>
              </div>
            </div>
          ) : (
            <div className="leave-idle">
              <p>أعد الجولة فوراً بنفس اللاعبين مع توزيع أدوار جديد من الصفر.</p>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRestartConfirm(true)}>
                <IconRefresh size={16} /> إعادة الجولة من البداية
              </button>
            </div>
          )}
        </section>

        <section className="leave-game-box">
          <h3 className="manage-title"><IconCrown size={17} /> دور المضيف</h3>
          {leaving ? (
            <p className="manage-status">
              <IconLogout size={16} /> غادرت اللعب وانت الآن مدير الغرفة. يمكنك متابعة النقاش والطرد،
              لكنك لا تصوّت ولا تُحتسب ضمن الأحياء.
            </p>
          ) : leaveConfirm ? (
            <div className="leave-confirm">
              <p>
                ستغادر اللعب كلاعب وتبقى مديراً للغرفة. لا يمكنك التصويت أو الفوز بعد ذلك،
                وتستمر اللعبة بين البقية.
              </p>
              <div className="leave-actions">
                <button type="button" className="btn btn-danger btn-sm" onClick={() => { onLeaveGame(); setLeaveConfirm(false); }}>
                  تأكيد مغادرة اللعب
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLeaveConfirm(false)}>
                  إلغاء
                </button>
              </div>
            </div>
          ) : (
            <div className="leave-idle">
              <p>تريد ترك اللعب مع البقاء مديراً للغرفة؟ يمكنك متابعة الطرد وإعادة الجولة.</p>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLeaveConfirm(true)}>
                <IconLogout size={16} /> مغادرة اللعب كمدير
              </button>
            </div>
          )}
        </section>
      </div>
    </Modal>
  );
}
