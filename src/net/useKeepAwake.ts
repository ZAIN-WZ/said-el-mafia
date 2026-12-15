import { useCallback, useEffect, useRef, useState } from 'react';
import NoSleep from 'nosleep.js';

const KEY = 'said-mafia:awake';

export function useKeepAwake() {
  const [enabled, setEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(KEY);
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const [mode, setMode] = useState<'wakeLock' | 'video' | 'none'>('none');
  const noSleepRef = useRef<NoSleep | null>(null);
  const wakeRef = useRef<any>(null);

  const enable = useCallback(async () => {
    let acquired = false;
    try {
      if ('wakeLock' in navigator) {
        const wakeLock = (navigator as any).wakeLock;
        wakeRef.current = await wakeLock.request('screen');
        acquired = true;
        setMode('wakeLock');
        wakeRef.current?.addEventListener?.('release', () => {
          wakeRef.current = null;
        });
      }
    } catch { /* fall back */ }

    if (!acquired) {
      try {
        if (!noSleepRef.current) noSleepRef.current = new NoSleep();
        await noSleepRef.current.enable();
        setMode('video');
      } catch {
        setMode('none');
      }
    }
    setEnabled(true);
    try { localStorage.setItem(KEY, '1'); } catch { /* ignore */ }
  }, []);

  const disable = useCallback(() => {
    try { wakeRef.current?.release?.(); } catch { /* ignore */ }
    wakeRef.current = null;
    try { noSleepRef.current?.disable(); } catch { /* ignore */ }
    setEnabled(false);
    setMode('none');
    try { localStorage.setItem(KEY, '0'); } catch { /* ignore */ }
  }, []);

  const toggle = useCallback(() => {
    if (enabled) disable();
    else void enable();
  }, [enabled, disable, enable]);

  useEffect(() => {
    if (!enabled) return;
    // الشاشة تبقى مضاءة تلقائياً من أول لحظة. بعض المتصفحات (خصوصاً iOS)
    // لا تسمح بتشغيل Wake Lock قبل لمسة أولى، لذا نعيد المحاولة عند أول ضغطة.
    void enable();
    const retryOnGesture = () => { void enable(); };
    document.addEventListener('pointerdown', retryOnGesture, { once: true, passive: true });
    const onVisible = () => {
      if (document.visibilityState === 'visible') void enable();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('pointerdown', retryOnGesture);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled, enable]);

  return { enabled, mode, enable, disable, toggle };
}

export function useAutoWakeOnce() {
  const { enabled, enable } = useKeepAwake();
  const done = useRef(false);

  useEffect(() => {
    if (enabled || done.current) return;
    const handler = () => {
      if (done.current) return;
      done.current = true;
      void enable();
    };
    document.addEventListener('pointerdown', handler, { once: true, passive: true });
    return () => document.removeEventListener('pointerdown', handler);
  }, [enabled, enable]);

  return { enabled };
}
