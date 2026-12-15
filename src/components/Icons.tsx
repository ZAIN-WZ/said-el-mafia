import type { SVGProps } from 'react';

type Props = SVGProps<SVGSVGElement> & { size?: number };

function base({ size = 22, ...props }: Props) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    ...props,
  };
}

export function IconPlay(p: Props) {
  return <svg {...base(p)}><path d="M8 5.5v13l10-6.5-10-6.5Z" fill="currentColor" stroke="none" /></svg>;
}
export function IconUsers(p: Props) {
  return <svg {...base(p)}><path d="M16 20v-1.5a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4V20" /><circle cx="9" cy="7" r="3.4" /><path d="M22 20v-1.5a4 4 0 0 0-3-3.87M16.5 3.7a3.4 3.4 0 0 1 0 6.6" /></svg>;
}
export function IconQr(p: Props) {
  return <svg {...base(p)}><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><path d="M14 14h3v3h-3zM20 14v3M17 20h4M14 20h.01M20 17v.01" /></svg>;
}
export function IconMoon(p: Props) {
  return <svg {...base(p)}><path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5 8.5 8.5 0 1 0 20.5 14.2Z" /></svg>;
}
export function IconSun(p: Props) {
  return <svg {...base(p)}><circle cx="12" cy="12" r="4.2" /><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.42-1.41M17.66 6.34l1.41-1.41" /></svg>;
}
export function IconVote(p: Props) {
  return <svg {...base(p)}><path d="M7 4h10l1 13H6L7 4Z" /><path d="m9.5 10 1.8 1.8L15 8" /><path d="M4 21h16" /></svg>;
}
export function IconCrown(p: Props) {
  return <svg {...base(p)}><path d="m3 7 4.5 4L12 4l4.5 7L21 7l-1.5 12h-15L3 7Z" /></svg>;
}
export function IconMute(p: Props) {
  return <svg {...base(p)}><path d="M11 5 6.5 9H3v6h3.5L11 19V5Z" /><path d="m16 9 5 5M21 9l-5 5" /></svg>;
}
export function IconVolume(p: Props) {
  return <svg {...base(p)}><path d="M11 5 6.5 9H3v6h3.5L11 19V5Z" /><path d="M15 9a4 4 0 0 1 0 6M17.5 6.5a7.5 7.5 0 0 1 0 11" /></svg>;
}
export function IconShield(p: Props) {
  return <svg {...base(p)}><path d="M12 3 5 6v5c0 4.6 3 8.1 7 10 4-1.9 7-5.4 7-10V6l-7-3Z" /><path d="m9 12 2 2 4-4" /></svg>;
}
export function IconEye(p: Props) {
  return <svg {...base(p)}><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="3" /></svg>;
}
export function IconSearch(p: Props) {
  return <svg {...base(p)}><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></svg>;
}
export function IconGun(p: Props) {
  return <svg {...base(p)}><path d="M3 9h12l2 2h4v3h-6l-2 2H9v-2H5v2H3V9Z" /><path d="M7 13v5" /></svg>;
}
export function IconCards(p: Props) {
  return <svg {...base(p)}><rect x="7" y="4" width="11" height="15" rx="1.5" transform="rotate(8 12 12)" /><path d="M5 7v13h11" /></svg>;
}
export function IconSkull(p: Props) {
  return <svg {...base(p)}><path d="M5 11a7 7 0 1 1 14 0c0 2.3-1.1 3.7-2.5 4.8V19h-9v-3.2C6.1 14.7 5 13.3 5 11Z" /><circle cx="9.2" cy="10.5" r="1.2" fill="currentColor" stroke="none" /><circle cx="14.8" cy="10.5" r="1.2" fill="currentColor" stroke="none" /><path d="M10 15h4" /></svg>;
}
export function IconClock(p: Props) {
  return <svg {...base(p)}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
}
export function IconCheck(p: Props) {
  return <svg {...base(p)}><path d="m4.5 12.5 5 5 10-11" /></svg>;
}
export function IconX(p: Props) {
  return <svg {...base(p)}><path d="m5 5 14 14M19 5 5 19" /></svg>;
}
export function IconPlus(p: Props) {
  return <svg {...base(p)}><path d="M12 5v14M5 12h14" /></svg>;
}
export function IconMinus(p: Props) {
  return <svg {...base(p)}><path d="M5 12h14" /></svg>;
}
export function IconWifi(p: Props) {
  return <svg {...base(p)}><path d="M2.5 9a15 15 0 0 1 19 0M5.5 12.5a10.5 10.5 0 0 1 13 0M8.5 16a6 6 0 0 1 7 0" /><circle cx="12" cy="19.5" r="1" fill="currentColor" stroke="none" /></svg>;
}
export function IconWifiOff(p: Props) {
  return <svg {...base(p)}><path d="M2.5 9a15 15 0 0 1 5-2.9M11 5.6A15 15 0 0 1 21.5 9M5.5 12.5a10.5 10.5 0 0 1 4-1.7M14 10.7a10.5 10.5 0 0 1 4.5 1.8M8.5 16a6 6 0 0 1 5-.7M12 19.5h.01M3 3l18 18" /></svg>;
}
export function IconBook(p: Props) {
  return <svg {...base(p)}><path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v18H6.5A2.5 2.5 0 0 0 4 22V4.5Z" /><path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20" /></svg>;
}
export function IconLamp(p: Props) {
  return <svg {...base(p)}><path d="M9 3h6l2 6H7l2-6Z" /><path d="M8 9v2a4 4 0 0 0 8 0V9M12 15v6M9 21h6" /></svg>;
}
export function IconChevron(p: Props) {
  return <svg {...base(p)}><path d="m9 6 6 6-6 6" /></svg>;
}
export function IconSend(p: Props) {
  return <svg {...base(p)}><path d="m3 3 18 9-18 9 3.5-9L3 3Z" /><path d="M6.5 12H21" /></svg>;
}
export function IconCopy(p: Props) {
  return <svg {...base(p)}><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></svg>;
}
export function IconRefresh(p: Props) {
  return <svg {...base(p)}><path d="M20 11a8 8 0 1 0-2.3 6.3" /><path d="M20 5v6h-6" /></svg>;
}
export function IconTarget(p: Props) {
  return <svg {...base(p)}><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" /></svg>;
}
export function IconLock(p: Props) {
  return <svg {...base(p)}><rect x="4.5" y="10" width="15" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>;
}
export function IconUser(p: Props) {
  return <svg {...base(p)}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>;
}
export function IconCamera(p: Props) {
  return <svg {...base(p)}><path d="M4 8h3l1.6-2.4A1.5 1.5 0 0 1 10 5h4a1.5 1.5 0 0 1 1.4.6L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" /><circle cx="12" cy="13" r="3.2" /></svg>;
}
export function IconHeart(p: Props) {
  return <svg {...base(p)}><path d="M12 20s-7-4.4-7-9.5A3.8 3.8 0 0 1 12 7a3.8 3.8 0 0 1 7 3.5C19 15.6 12 20 12 20Z" /></svg>;
}
export function IconScale(p: Props) {
  return <svg {...base(p)}><path d="M12 3v18M7 21h10M4 7h16M6 7l-3 6h6L6 7ZM18 7l-3 6h6l-3-6Z" /></svg>;
}
export function IconStar(p: Props) {
  return <svg {...base(p)}><path d="m12 3 2.7 5.7 6.3.8-4.7 4.3 1.2 6.2-5.5-3-5.5 3 1.2-6.2L3 9.5l6.3-.8L12 3Z" /></svg>;
}
export function IconInfo(p: Props) {
  return <svg {...base(p)}><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg>;
}
export function IconArrow(p: Props) {
  return <svg {...base(p)}><path d="M19 12H5M11 6l-6 6 6 6" /></svg>;
}
export function IconLogout(p: Props) {
  return <svg {...base(p)}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5M21 12H9" /></svg>;
}
