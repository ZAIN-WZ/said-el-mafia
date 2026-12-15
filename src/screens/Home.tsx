import { useState } from 'react';
import hero from '../assets/brand/hero.jpg';
import icon from '../assets/brand/icon.jpg';
import type { ServerInfo } from '../net/useHostRoom';
import type { Session } from '../net/useGuestRoom';
import { loadProfile, saveProfile } from '../profile';
import { AvatarPicker } from '../components/Profile';
import { RulesModal } from '../components/RulesModal';
import {
  IconBook,
  IconChevron,
  IconLamp,
  IconLock,
  IconPlay,
  IconQr,
  IconRefresh,
  IconShield,
  IconUsers,
  IconWifiOff,
} from '../components/Icons';
import { useKeepAwake } from '../net/useKeepAwake';

interface CreateProps {
  serverInfo: ServerInfo | null;
  onCreate: (name: string, avatar?: string) => void;
  error?: string | null;
  onBack?: () => void;
}

export function CreateRoomScreen({ serverInfo, onCreate, error, onBack }: CreateProps) {
  const stored = loadProfile();
  const [name, setName] = useState(stored.name);
  const [avatar, setAvatar] = useState<string | undefined>(stored.avatar);
  const [rules, setRules] = useState(false);
  const awake = useKeepAwake();

  const submit = () => {
    const clean = name.trim().replace(/\s+/g, ' ').slice(0, 18);
    if (!clean) return;
    saveProfile({ name: clean, avatar });
    onCreate(clean, avatar);
  };

  return (
    <div className="home">
      <div className="home-bg" style={{ backgroundImage: `url(${hero})` }} />
      <div className="home-vignette" />
      <div className="home-content">
        <div className="home-brand">
          <img className="app-icon" src={icon} alt="صيد المافيا" />
          <div className="home-brand-text">
            <span className="eyebrow">لعبة استنتاج جماعية · شبكة محلية</span>
            <h1>صيد المافيا</h1>
            <p>صوتٌ واحد قد يقلب المدينة... أو يدفنها.</p>
          </div>
        </div>

        <div className="home-panel">
          {onBack && (
            <button type="button" className="back-link" onClick={onBack}>
              <IconChevron size={16} />
              <span>تراجع</span>
            </button>
          )}
          <div className="panel-head">
            <h2>أنشئ غرفة جديدة</h2>
            <span className="host-badge"><IconLock size={14} /> أنت المضيف</span>
          </div>
          <label className="field">
            <span>اسمك في اللعبة</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') submit(); }}
              maxLength={18}
              placeholder="مثال: أبو سامر"
              autoComplete="off"
              autoFocus
            />
          </label>
          <AvatarPicker
            name={name}
            avatar={avatar}
            onChange={setAvatar}
            hint="اختيارية — تظهر بجانب اسمك، وتُحفظ على جهازك للمرات القادمة."
          />
          {error && <p className="form-error">{error}</p>}
          <button type="button" className="btn btn-primary btn-lg btn-block" onClick={submit} disabled={!name.trim()}>
            <IconPlay size={19} /> إنشاء الغرفة
          </button>
          <p className="panel-hint">
            <IconUsers size={15} /> من 5 إلى 15 لاعباً · لا حاجة لأي تطبيق على أجهزة اللاعبين
          </p>
          <div className="home-quick-actions">
            <button type="button" className="link-btn" onClick={() => setRules(true)}>
              <IconBook size={16} /> كيف تُلعب؟
            </button>
            <button
              type="button"
              className={`link-btn ${awake.enabled ? 'is-on' : ''}`}
              onClick={awake.toggle}
            >
              <IconLamp size={16} /> {awake.enabled ? 'الشاشة مضاءة' : 'إبقاء الشاشة مضاءة'}
            </button>
          </div>
        </div>

        <div className="feature-row">
          <span><IconWifiOff size={16} /> بدون إنترنت</span>
          <span><IconQr size={16} /> دخول بالباركود</span>
          <span><IconShield size={16} /> أدوار سرّية</span>
        </div>

        <p className="home-foot">
          {serverInfo ? 'الغرفة جاهزة على شبكة Wi-Fi.' : 'جارٍ تجهيز الغرفة...'}
        </p>
      </div>
      <RulesModal open={rules} onClose={() => setRules(false)} />
    </div>
  );
}

export function JoinScreen({
  session,
  status,
  error,
  notice,
  pendingName,
  onJoin,
  onLeave,
}: {
  session: Session | null;
  status: 'connecting' | 'online' | 'offline' | 'no_host' | 'host_offline';
  error: string | null;
  notice: string | null;
  pendingName: string;
  onJoin: (name: string, avatar?: string) => void;
  onLeave: () => void;
}) {
  const stored = loadProfile();
  const [name, setName] = useState(session?.name || pendingName || stored.name);
  const [avatar, setAvatar] = useState<string | undefined>(stored.avatar);
  const [rules, setRules] = useState(false);
  const awake = useKeepAwake();
  const waiting = !!session;

  const submit = () => {
    const clean = name.trim().replace(/\s+/g, ' ').slice(0, 18);
    if (!clean) return;
    saveProfile({ name: clean, avatar });
    onJoin(clean, avatar);
  };

  return (
    <div className="home home-join">
      <div className="home-bg" style={{ backgroundImage: `url(${hero})` }} />
      <div className="home-vignette" />
      <div className="home-content">
        <div className="home-brand is-compact">
          <img className="app-icon" src={icon} alt="صيد المافيا" />
          <div className="home-brand-text">
            <span className="eyebrow">انضم إلى الغرفة</span>
            <h1>صيد المافيا</h1>
            <p>المدينة تنتظر شهودك.</p>
          </div>
        </div>

        {session && waiting ? (
          <div className="home-panel waiting-panel">
            <span className="spinner large" />
            <h2>مرحباً {session.name}</h2>
            <p>
              {status === 'no_host'
                ? 'المضيف لم يفتح الغرفة بعد. سيتم الدخول تلقائياً عندما يبدأ.'
                : status === 'host_offline'
                  ? 'المضيف يعيد الاتصال... انتظر لحظات.'
                  : 'جارٍ إعادة الاتصال بالغرفة...'}
            </p>
            <button type="button" className="btn btn-ghost btn-block" onClick={onLeave}>
              <IconRefresh size={17} /> دخول باسم آخر
            </button>
          </div>
        ) : (
          <div className="home-panel">
            <div className="panel-head">
              <h2>انضم للغرفة</h2>
              <span className="host-badge guest"><IconUsers size={14} /> لاعب</span>
            </div>
            <label className="field">
              <span>اسمك في اللعبة</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') submit(); }}
                maxLength={18}
                placeholder="اكتب اسمك"
                autoComplete="off"
                autoFocus
              />
            </label>
            <AvatarPicker
              name={name}
              avatar={avatar}
              onChange={setAvatar}
              hint="اختيارية — تُحفظ مع اسمك وتظهر لكل اللاعبين في هذه الغرفة."
            />
            {error && <p className="form-error">{error}</p>}
            {!error && notice && <p className="form-note">{notice}</p>}
            <button type="button" className="btn btn-primary btn-lg btn-block" onClick={submit} disabled={!name.trim() || status === 'offline'}>
              <IconPlay size={19} /> انضم للعبة
            </button>
            <p className="panel-hint">
              {status === 'no_host'
                ? 'بانتظار المضيف... تأكد أن صاحب الغرفة فتح التطبيق.'
                : status === 'connecting' || status === 'offline'
                  ? 'جارٍ الاتصال بالغرفة...'
                  : 'أنت على نفس شبكة Wi-Fi الخاصة بالمضيف.'}
            </p>
            <div className="home-quick-actions">
              <button type="button" className="link-btn" onClick={() => setRules(true)}>
                <IconBook size={16} /> كيف تُلعب؟
              </button>
              <button
                type="button"
                className={`link-btn ${awake.enabled ? 'is-on' : ''}`}
                onClick={awake.toggle}
              >
                <IconLamp size={16} /> {awake.enabled ? 'الشاشة مضاءة' : 'إبقاء الشاشة مضاءة'}
              </button>
            </div>
          </div>
        )}

        <div className="feature-row">
          <span><IconQr size={16} /> باركود الغرفة</span>
          <span><IconWifiOff size={16} /> بدون إنترنت</span>
          <span><IconShield size={16} /> هوية سرّية</span>
        </div>
      </div>
      <RulesModal open={rules} onClose={() => setRules(false)} />
    </div>
  );
}
