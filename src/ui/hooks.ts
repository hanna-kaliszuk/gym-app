import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';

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

/** Width (whole px) and height of an element, kept up to date; 0 before it is measured. */
export function useSize(element: RefObject<HTMLElement | null>): { width: number; height: number } {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = element.current;
    if (!el) return;
    const measure = () => setSize({ width: Math.round(el.clientWidth), height: el.clientHeight });
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    return () => observer.disconnect();
  }, [element]);
  return size;
}

/**
 * When `state` changes, what had the focus may be gone (a tapped button with its card): then the new
 * card in `place` takes it, so that a screen reader says what came and Tab goes on from there.
 * `state`: null while loading, as nothing had the focus then.
 */
export function useKeptFocus(place: RefObject<HTMLElement | null>, state: string | boolean | null): void {
  const before = useRef(state);
  useEffect(() => {
    const loaded = before.current !== null;
    if (before.current === state) return;
    before.current = state;
    if (!loaded) return;
    const at = document.activeElement;
    if (!at || at === document.body) place.current?.querySelector<HTMLElement>('.goal-card')?.focus({ preventScroll: true });
  }, [place, state]);
}

/**
 * The point of a chart chosen with a touch: a tap takes the nearest one (`near`), a finger moved
 * sideways goes through them, the same point again or a tap outside `chart` hides it. Arrow keys too.
 */
export function useTouchedPoint(chart: RefObject<HTMLElement | null>, near: (e: PointerEvent) => number, last: number) {
  const [chosen, setChosen] = useState<number | null>(null);
  useEffect(() => {
    if (chosen === null) return;
    const away = (e: Event) => !chart.current?.contains(e.target as Node) && setChosen(null);
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [chosen, chart]);
  const handlers = {
    onPointerDown: (e: PointerEvent) => {
      const i = near(e);
      setChosen(i === chosen ? null : i);
    },
    onPointerMove: (e: PointerEvent) => {
      if (chosen !== null && (e.pointerType !== 'mouse' || e.buttons > 0)) setChosen(near(e));
    },
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') setChosen(Math.max(0, (chosen ?? last) - 1));
      else if (e.key === 'ArrowRight') setChosen(Math.min(last, (chosen ?? last - 1) + 1));
      else if (e.key === 'Escape') setChosen(null);
      else return;
      e.preventDefault();
    },
  };
  return { chosen, handlers };
}

/**
 * Height from the top of an element to the bar at the bottom; null before it is measured. For a page
 * that chooses its layout by what fits.
 */
export function useRoom(element: RefObject<HTMLElement | null>): number | null {
  const [room, setRoom] = useState<number | null>(null);
  useLayoutEffect(() => {
    const measure = () => {
      const bar = document.querySelector('.tabbar')?.getBoundingClientRect();
      // Not there while the keyboard is open: then the page stays as it was.
      if (element.current && bar?.height) setRoom(Math.floor(bar.top - element.current.getBoundingClientRect().top - window.scrollY));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [element]);
  return room;
}

/**
 * Scrolling between the pages of one tab: a page opened for the first time starts at its top, one
 * that was left (its name is the same again) shows the same place. Its data loads a moment later,
 * so the place is looked for until the page is long enough, or until the screen is touched.
 */
export function useReturnScroll(page: string): void {
  // The pages opened one from another, each with the place where it was left.
  const trail = useRef<{ page: string; y: number }[]>([{ page, y: 0 }]);
  const y = useRef(0);

  useEffect(() => {
    const remember = () => (y.current = window.scrollY);
    window.addEventListener('scroll', remember, { passive: true });
    return () => window.removeEventListener('scroll', remember);
  }, []);

  useLayoutEffect(() => {
    const list = trail.current;
    if (list.at(-1)!.page === page) return;
    const before = list.findIndex((p) => p.page === page);
    if (before === -1) {
      list.at(-1)!.y = y.current;
      list.push({ page, y: 0 });
      window.scrollTo(0, 0);
      return;
    }
    list.length = before + 1;
    const target = list[before]!.y;
    const observer = new ResizeObserver(() => go());
    const stop = () => {
      observer.disconnect();
      window.removeEventListener('pointerdown', stop);
      window.clearTimeout(timer);
    };
    const go = () => {
      window.scrollTo(0, target);
      if (Math.abs(window.scrollY - target) <= 1) stop();
    };
    const timer = window.setTimeout(stop, 1500);
    window.addEventListener('pointerdown', stop);
    observer.observe(document.body);
    go();
    return stop;
  }, [page]);
}
