import { useEffect, useRef, useState } from 'react';
import type { TimerView } from '../game/types';

export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function useCountdown(timer: TimerView | null): number {
  const deadlineRef = useRef(0);
  const keyRef = useRef('');
  const now = useNow(500);

  useEffect(() => {
    if (!timer) return;
    const key = `${timer.kind}:${timer.endsAt}`;
    const remaining = Math.max(0, timer.endsAt - timer.serverNow);
    deadlineRef.current = Date.now() + remaining;
    keyRef.current = key;
  }, [timer?.endsAt, timer?.serverNow, timer?.kind]);

  if (!timer) return 0;
  return Math.max(0, deadlineRef.current - now);
}

export function formatTime(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}
