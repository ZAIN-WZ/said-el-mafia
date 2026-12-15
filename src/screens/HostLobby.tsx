import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import type { GameView, RoleId } from '../game/types';
import { mafiaTotal, specialTotal, startProblem, townTotal } from '../game/lobby';
import {
  MAFIA_CONFIG_ROLES,
  NEUTRAL_ROLES,
  ROLES,
  TOWN_ROLES,
  roleName,
} from '../game/roles';
import type { ServerInfo } from '../net/useHostRoom';
import { PlayerChip } from '../components/PlayerChip';
import { RoleThumb } from '../components/RoleCard';
import { TopBar } from '../components/TopBar';
import { RulesModal } from '../components/RulesModal';
import { Modal } from '../components/Modal';
import {
  IconCheck,
  IconChevron,
  IconCopy,
  IconCrown,
  IconMinus,
  IconPlus,
  IconQr,
  IconRefresh,
  IconUsers,
  IconX,
} from '../components/Icons';

interface Props {
  view: GameView;
  serverInfo: ServerInfo | null;
  onAction: (type: string, data?: any) => void;
  onStart: () => void;
  onKick: (playerId: string) => void;
  onProfile?: () => void;
  onBack?: () => void;
}

function buildJoinUrl(serverInfo: ServerInfo | null): string {
  const port = location.port ? `:${location.port}` : '';
  const ip = serverInfo?.ips?.[0]?.address;
  if (ip) return `http://${ip}${port}/`;
  if (location.hostname && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
    return `http://${location.hostname}${port}/`;
  }
  return '';
}

export function HostLobby({ view, serverInfo, onAction, onStart, onKick, onProfile, onBack }: Props) {
  const [rules, setRules] = useState(false);
  const [copied, setCopied] = useState(false);
  const [closeConfirm, setCloseConfirm] = useState(false);
  const joinUrl = buildJoinUrl(serverInfo);
  const problem = startProblem(view);
  const specials = specialTotal(view.roleCounts);
  const mafia = mafiaTotal(view.roleCounts);
  const town = townTotal(view.players.length, view.roleCounts);
  const emptySeats = Math.max(0, 5 - view.players.length);

  const moveKillRole = (index: number, dir: -1 | 1) => {
    const order = view.settings.killOrder.slice();
    const next = index + dir;
    if (next < 0 || next >= order.length) return;
    [order[index], order[next]] = [order[next], order[index]];
    onAction('setSetting', { key: 'killOrder', value: order });
  };

  const copy = async () => {
    if (!joinUrl) return;
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = joinUrl;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); setCopied(true); window.setTimeout(() => setCopied(false), 2000); } catch { /* ignore */ }
      ta.remove();
    }
  };

  return (
    <div className="app-shell lobby-shell">
      <TopBar
        phaseLabel="غرفة الانتظار"
        subLabel={`${view.players.length}/15 لاعباً`}
        status="online"
        onRules={() => setRules(true)}
        onProfile={onProfile}
        avatar={view.me.avatar}
      />
      <main className="lobby">
        <section className="card-surface lobby-hero">
          <div className="lobby-hero-copy">
            {onBack && (
              <button type="button" className="back-link lobby-back" onClick={() => setCloseConfirm(true)}>
                <IconChevron size={16} />
                <span>تراجع</span>
              </button>
            )}
            <span className="eyebrow"><IconCrown size={14} /> أنت مضيف الغرفة</span>
            <h1>اجمع اللاعبين حول الفانوس</h1>
            <p>
              امسح الباركود بكاميرا الجوال للانضمام. الجميع على نفس شبكة Wi-Fi أو نقطة اتصال هاتفك.
            </p>
            <div className="host-name-line">
              <IconCrown size={15} /> المضيف: {view.hostName}
            </div>
            <div className="join-url">
              <code dir="ltr">{joinUrl || 'جاري تجهيز رابط الشبكة...'}</code>
              <button type="button" className="icon-btn" onClick={copy} disabled={!joinUrl} title="نسخ الرابط">
                {copied ? <IconCheck size={18} /> : <IconCopy size={18} />}
              </button>
            </div>
            <p className="mini-note">
              <IconQr size={15} /> الدخول بالباركود فقط. إذا لم يعمل الرابط، تأكد أن الجهازين على نفس الشبكة.
            </p>
          </div>
          <div className="qr-wrap">
            {joinUrl ? <QrImage url={joinUrl} /> : <div className="qr-placeholder"><span className="spinner" /></div>}
            <span className="qr-caption">امسح للانضمام</span>
            <p className="qr-note">
              لا تحتاجون إلى تثبيت التطبيق: أصحاب الأجهزة الأخرى (مثل iPhone أو الحاسوب) يمكنهم
              تصوير الباركود وفتح الرابط مباشرةً في المتصفح.
            </p>
          </div>
        </section>

        <div className="lobby-columns">
          <section className="card-surface lobby-players">
            <header className="section-head">
              <div>
                <h2><IconUsers size={18} /> اللاعبون</h2>
                <p>{view.players.length} من 15 · تحتاج 5 على الأقل</p>
              </div>
              <span className={`count-badge ${view.players.length >= 5 ? 'ok' : ''}`}>{view.players.length}/15</span>
            </header>
            <div className="player-list">
              {view.players.map((p) => (
                <div key={p.id} className="player-row">
                  <PlayerChip player={p} isMe={p.id === view.me.id} />
                  {!p.isHost && (
                    <button type="button" className="kick-btn" onClick={() => onKick(p.id)} title={`إخراج ${p.name}`}>
                      <IconX size={15} />
                    </button>
                  )}
                </div>
              ))}
              {Array.from({ length: emptySeats }).map((_, i) => (
                <div key={`empty-${i}`} className="empty-seat">
                  <span className="empty-avatar">+</span>
                  <span>مقعد فارغ</span>
                </div>
              ))}
            </div>
            {view.players.length < 5 && (
              <p className="inline-warn">بانتظار {5 - view.players.length} لاعبين على الأقل لبدء اللعبة.</p>
            )}
          </section>

          <section className="card-surface lobby-roles">
            <header className="section-head">
              <div>
                <h2>توزيع الأدوار</h2>
                <p>اختر عدد اللاعبين للأدوار الخاصة — والباقي يُوزَّع تلقائياً.</p>
              </div>
              <span className="count-badge">{specials} دور خاص</span>
            </header>

            <div className="role-summary-strip">
              <span className="sum-pill mafia">مافيا: {mafia}</span>
              <span className="sum-pill town">مدينة: {town}</span>
            </div>

            <RoleGroup title="المافيا" tone="mafia" roles={MAFIA_CONFIG_ROLES} counts={view.roleCounts} onAction={onAction} />
            <RoleGroup title="المدينة" tone="town" roles={TOWN_ROLES} counts={view.roleCounts} onAction={onAction} />
            <RoleGroup title="محايد" tone="neutral" roles={NEUTRAL_ROLES} counts={view.roleCounts} onAction={onAction} />

            {specials > view.players.length && (
              <p className="inline-warn danger">الأدوار المختارة أكبر من عدد اللاعبين — قلّل الأدوار أو أضف لاعبين.</p>
            )}
            {mafia < 1 && <p className="inline-warn danger">يجب اختيار مافيا واحدة على الأقل.</p>}
          </section>

          <section className="card-surface lobby-settings">
            <header className="section-head">
              <div>
                <h2>إعدادات الجولة</h2>
              </div>
            </header>
            <div className="settings-list">
              <Toggle
                label="البدء بالليل"
                hint="أول جولة تبدأ بإجراءات ليلية قبل أول نهار."
                checked={view.settings.startAtNight}
                onChange={(v) => onAction('setSetting', { key: 'startAtNight', value: v })}
              />
              <Toggle
                label="السماح بالتصويت للنفس"
                hint="يمكن للاعب اختيار نفسه في التصويت."
                checked={view.settings.allowSelfVote}
                onChange={(v) => onAction('setSetting', { key: 'allowSelfVote', value: v })}
              />
              <Toggle
                label="إظهار دور المقتول"
                hint="يُكشف دور اللاعب عند موته أو إقصائه."
                checked={view.settings.revealRoleOnDeath}
                onChange={(v) => onAction('setSetting', { key: 'revealRoleOnDeath', value: v })}
              />
              <label className="select-row">
                <span>
                  <b>قرار القتل</b>
                  <small>من يملك قرار الاغتيال كل ليلة.</small>
                </span>
                <select
                  value={view.settings.killMode}
                  onChange={(e) => onAction('setSetting', { key: 'killMode', value: e.target.value })}
                >
                  <option value="chain">تسلسل القيادة</option>
                  <option value="godfather">العراب أولاً</option>
                  <option value="roles">أغلبية الأدوار</option>
                </select>
              </label>
              <p className="kill-mode-note">
                {view.settings.killMode === 'chain'
                  ? 'أول دور حيّ في التسلسل يقرر، وينتقل القرار إلى الذي بعده عند موته.'
                  : view.settings.killMode === 'godfather'
                    ? 'العراب يقتل وحده. إذا مات، ينتقل القرار إلى تصويت جميع أفراد المافيا.'
                    : 'صوت واحد لكل دور مافيا، والأغلبية بين الأدوار تحدد الهدف.'}
              </p>
              {view.settings.killMode === 'chain' && (
                <div className="kill-order-box">
                  <div className="kill-order-head">
                    <b>تسلسل قرار القتل</b>
                    <small>الأول هو صاحب القرار. إذا مات ينتقل القرار إلى الذي بعده.</small>
                  </div>
                  <div className="kill-order-list">
                    {view.settings.killOrder.map((role, index) => (
                      <div key={role} className="kill-order-row">
                        <span className="kill-order-rank">{index + 1}</span>
                        <RoleThumb role={role} />
                        <span className="kill-order-name">{ROLES[role].name}</span>
                        <div className="kill-order-buttons" dir="ltr">
                          <button
                            type="button"
                            className="kill-order-btn up"
                            disabled={index === 0}
                            onClick={() => moveKillRole(index, -1)}
                            aria-label={`رفع ${ROLES[role].name}`}
                          >
                            <IconChevron size={14} />
                          </button>
                          <button
                            type="button"
                            className="kill-order-btn down"
                            disabled={index === view.settings.killOrder.length - 1}
                            onClick={() => moveKillRole(index, 1)}
                            aria-label={`خفض ${ROLES[role].name}`}
                          >
                            <IconChevron size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <label className="select-row">
                <span>
                  <b>نفوذ العراب</b>
                  <small>نسخة العراب: دوره المعتاد أو صوت مزدوج فعّال في كل أنماط القتل.</small>
                </span>
                <select
                  value={view.settings.godfatherVariant}
                  onChange={(e) => onAction('setSetting', { key: 'godfatherVariant', value: e.target.value })}
                >
                  <option value="current">دور العراب الحالي</option>
                  <option value="doubleVote">صوت مزدوج سري</option>
                </select>
              </label>
              <p className="kill-mode-note">
                {view.settings.godfatherVariant === 'current'
                  ? 'العراب يبقى كما هو: قرار القتل حسب النمط المختار، وصوته في النهار صوت واحد.'
                  : 'يُحسب صوت العراب صوتين في تصويت النهار في كل أنماط القتل. الوزن سري ولا يظهر في المعاينة الحية للمدينة، والتصويت يصبح مخفياً إلزامياً.'}
              </p>
              {view.settings.godfatherVariant === 'doubleVote' && view.roleCounts.mafia_leader === 0 && (
                <p className="inline-warn">أضف العراب إلى توزيع الأدوار لتفعيل الصوت المزدوج.</p>
              )}
              <label className="select-row">
                <span>
                  <b>خصوصية التصويت</b>
                  <small>إخفاء هوية المصوّتين أو إظهارها في المعاينة والنتيجة.</small>
                </span>
                <select
                  value={view.settings.godfatherVariant === 'doubleVote' ? 'hidden' : view.settings.voteVisibility}
                  disabled={view.settings.godfatherVariant === 'doubleVote'}
                  onChange={(e) => onAction('setSetting', { key: 'voteVisibility', value: e.target.value })}
                >
                  <option value="hidden">تصويت مخفي</option>
                  <option value="visible">تصويت ظاهر</option>
                </select>
              </label>
              <p className="kill-mode-note">
                {view.settings.godfatherVariant === 'doubleVote'
                  ? 'صوت العراب المزدوج يفرض التصويت المخفي تلقائياً حتى لا ينكشف وزنه.'
                  : view.settings.voteVisibility === 'visible'
                    ? 'في التصويت الظاهر تُعرض أسماء المصوّتين وأصحاب الاختيارات المبدئية للجميع.'
                    : 'في التصويت المخفي تُعرض الأعداد فقط، ولا تُكشف هوية أي مصوّت.'}
              </p>
              <label className="select-row">
                <span><b>وقت النقاش</b><small>مؤقّت النهار — لا يوقف اللعبة تلقائياً.</small></span>
                <select
                  value={view.settings.discussionSeconds}
                  onChange={(e) => onAction('setSetting', { key: 'discussionSeconds', value: Number(e.target.value) })}
                >
                  <option value={0}>بدون مؤقت</option>
                  <option value={120}>دقيقتان</option>
                  <option value={180}>3 دقائق</option>
                  <option value={300}>5 دقائق</option>
                  <option value={600}>10 دقائق</option>
                </select>
              </label>
              <label className="select-row">
                <span><b>وقت التصويت</b><small>مؤقّت اختياري لجولة التصويت.</small></span>
                <select
                  value={view.settings.votingSeconds}
                  onChange={(e) => onAction('setSetting', { key: 'votingSeconds', value: Number(e.target.value) })}
                >
                  <option value={0}>بدون مؤقت</option>
                  <option value={60}>دقيقة</option>
                  <option value={120}>دقيقتان</option>
                  <option value={180}>3 دقائق</option>
                </select>
              </label>
            </div>
          </section>
        </div>

        <div className="lobby-startbar">
          <div className="startbar-info">
            <div className="startbar-count">
              <b>{view.players.length}</b>
              <span>لاعباً</span>
            </div>
            <div className="startbar-detail">
              <strong>{problem ? 'الغرفة غير جاهزة بعد' : 'كل شيء جاهز لبدء الصيد'}</strong>
              <span>{problem || `${mafia} مافيا · ${town} مدينة`}</span>
            </div>
          </div>
          <button type="button" className="btn btn-primary btn-lg" onClick={onStart} disabled={!!problem}>
            بدء اللعبة
          </button>
        </div>
      </main>
      <Modal open={closeConfirm} onClose={() => setCloseConfirm(false)} title="إغلاق الغرفة والتراجع؟">
        <div className="close-room-confirm">
          <p>
            سيتم إغلاق الغرفة وطرد جميع اللاعبين المنتظرين، وستعود إلى القائمة الرئيسية.
            يمكنك إنشاء غرفة جديدة في أي وقت.
          </p>
          <div className="leave-actions">
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                setCloseConfirm(false);
                onBack?.();
              }}
            >
              نعم، أغلق الغرفة وتراجع
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setCloseConfirm(false)}>
              إلغاء
            </button>
          </div>
        </div>
      </Modal>
      <RulesModal open={rules} onClose={() => setRules(false)} />
    </div>
  );
}

function QrImage({ url }: { url: string }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(url, {
      width: 720,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#171114', light: '#f3e6cf' },
    }).then((data) => { if (alive) setSrc(data); }).catch(() => { /* ignore */ });
    return () => { alive = false; };
  }, [url]);
  return src
    ? <img className="qr-img" src={src} alt="باركود الانضمام إلى الغرفة" />
    : <div className="qr-placeholder"><span className="spinner" /></div>;
}

function RoleGroup({
  title,
  tone,
  roles,
  counts,
  onAction,
}: {
  title: string;
  tone: 'mafia' | 'town' | 'neutral';
  roles: typeof TOWN_ROLES;
  counts: Record<RoleId, number>;
  onAction: (type: string, data?: any) => void;
}) {
  return (
    <div className={`role-group tone-${tone}`}>
      <h3 className="role-group-title">{title}</h3>
      {roles.map((def) => {
        const count = counts[def.id] || 0;
        const max = def.unique ? 1 : 15;
        return (
          <div key={def.id} className={`role-row ${count > 0 ? 'is-active' : ''}`}>
            <RoleThumb role={def.id} />
            <div className="role-row-copy">
              <b>{def.name}{def.id === 'elder' && <em className="weight-note">صوت ×3 بعد الكشف</em>}</b>
              <small>{def.tagline}</small>
            </div>
            <div className="stepper" dir="ltr">
              <button
                type="button"
                className="step-btn"
                onClick={() => onAction('setRoleCount', { role: def.id, count: count - 1 })}
                disabled={count <= 0}
                aria-label={`تقليل ${def.name}`}
              >
                <IconMinus size={15} />
              </button>
              <b className="step-value">{count}</b>
              <button
                type="button"
                className="step-btn add"
                onClick={() => onAction('setRoleCount', { role: def.id, count: count + 1 })}
                disabled={count >= max}
                aria-label={`زيادة ${def.name}`}
              >
                <IconPlus size={15} />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="toggle-row">
      <span><b>{label}</b><small>{hint}</small></span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        className={`switch ${checked ? 'is-on' : ''}`}
        onClick={() => onChange(!checked)}
      >
        <i />
      </button>
    </label>
  );
}
