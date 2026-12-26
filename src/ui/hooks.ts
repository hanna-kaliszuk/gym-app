import { useEffect, useState } from 'react';

/**
 * Current time, refreshed a few times per second and immediately when the app becomes visible.
 * Only triggers re-renders — durations are always computed from saved timestamps (spec §7).
 */
export function useNow(intervalMs = 250): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = window.setInterval(tick, intervalMs);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('focus', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('focus', tick);
    };
  }, [intervalMs]);
  return now;
}

/** Keeps the screen on while `active`, if the system allows it. Re-acquired after returning to the app. */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      if (document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      try {
        lock = await navigator.wakeLock.request('screen');
        if (cancelled) void lock.release();
      } catch {
        /* not allowed (e.g. low battery mode) — fine, it's optional */
      }
    };
    void acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', acquire);
      void lock?.release();
    };
  }, [active]);
}

/**
 * Height of the on-screen keyboard in px (0 when closed). iOS lays the keyboard over the page
 * without resizing it, so whatever should stay above it has to be moved by this much. While it
 * is open, <html data-keyboard> hides the tab bar (theme.css).
 */
export function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      const covered = Math.round(window.innerHeight - vv.height - vv.offsetTop);
      // Small differences are browser bars; a zoomed page is not a keyboard.
      const open = covered > 120 && vv.scale < 1.05;
      setHeight(open ? covered : 0);
      document.documentElement.toggleAttribute('data-keyboard', open);
    };
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
      document.documentElement.removeAttribute('data-keyboard');
    };
  }, []);
  return height;
}
