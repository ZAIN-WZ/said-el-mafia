import type { ReactNode } from 'react';
import type { GuestStatus } from '../net/useGuestRoom';
import type { NetStatus } from '../net/useHostRoom';
import { useKeepAwake } from '../net/useKeepAwake';
import icon from '../assets/brand/icon.jpg';
import { IconBook, IconLamp, IconShield, IconUser, IconWifi, IconWifiOff } from './Icons';

interface Props {
  phaseLabel: string;
  subLabel?: string;
  status?: NetStatus | GuestStatus;
  onRules: () => void;
  onManage?: () => void;
  onProfile?: () => void;
  avatar?: string;
  timer?: ReactNode;
}

const statusText: Record<string, string> = {
  online: 'متصل',
  connecting: 'جارٍ الاتصال',
  offline: 'انقطع الاتصال',
  no_host: 'بانتظار المضيف',
  host_offline: 'المضيف غير متصل',
};

export function TopBar({ phaseLabel, subLabel, status = 'online', onRules, onManage, onProfile, avatar, timer }: Props) {
  const awake = useKeepAwake();
  const online = status === 'online';
  return (
    <header className="topbar">
      <div className="topbar-brand">
        <img src={icon} alt="صيد المافيا" />
        <div>
          <b>صيد المافيا</b>
          <small>{phaseLabel}{subLabel ? ` · ${subLabel}` : ''}</small>
        </div>
      </div>
      <div className="topbar-actions">
        {timer}
        <button
          type="button"
          className={`icon-btn awake-btn ${awake.enabled ? 'is-on' : ''}`}
          onClick={awake.toggle}
          title={awake.enabled ? 'الشاشة مضاءة — اضغط للإيقاف' : 'إبقاء الشاشة مضاءة'}
          aria-label="إبقاء الشاشة مضاءة"
        >
          <IconLamp size={19} />
        </button>
        {onProfile && (
          <button
            type="button"
            className="icon-btn profile-btn"
            onClick={onProfile}
            title="ملفي الشخصي"
            aria-label="ملفي الشخصي"
          >
            {avatar ? <img src={avatar} alt="" /> : <IconUser size={19} />}
          </button>
        )}
        <button type="button" className="icon-btn" onClick={onRules} title="قواعد اللعبة" aria-label="قواعد اللعبة">
          <IconBook size={19} />
        </button>
        {onManage && (
          <button type="button" className="icon-btn manage-btn" onClick={onManage} title="إدارة الغرفة" aria-label="إدارة الغرفة">
            <IconShield size={19} />
          </button>
        )}
        <span className={`conn-pill ${online ? 'is-online' : 'is-offline'}`} title={statusText[status] || status}>
          {online ? <IconWifi size={15} /> : <IconWifiOff size={15} />}
          <span>{statusText[status] || status}</span>
        </span>
      </div>
    </header>
  );
}
