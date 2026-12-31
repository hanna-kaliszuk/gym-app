/*
 * Pauses during a workout. Each pause is a time range; the last one is open while paused.
 * Every duration in a workout (total, warm-up, sets, rests, countdowns) is measured in
 * "active" time, i.e. with the pauses taken out — so pausing simply stops all the clocks.
 */

export interface Pause {
  from: number;
  /** Missing while the pause is still on. */
  to?: number;
}

/** Milliseconds of pause inside [from, to]; an open pause lasts until `to`. */
export function pausedMs(pauses: Pause[] | undefined, from: number, to: number): number {
  let total = 0;
  for (const p of pauses ?? []) {
    const a = Math.max(p.from, from);
    const b = Math.min(p.to ?? to, to);
    if (b > a) total += b - a;
  }
  return total;
}

/** Milliseconds between `from` and `to` that were not paused. */
export function activeMs(pauses: Pause[] | undefined, from: number, to: number): number {
  return Math.max(0, to - from - pausedMs(pauses, from, to));
}

export function isPaused(session: { pauses?: Pause[] }): boolean {
  const last = session.pauses?.[session.pauses.length - 1];
  return last !== undefined && last.to === undefined;
}

/**
 * The time for the clocks on the screen. They tick a few times a second, so the last tick may be
 * older than a pause just started; without this a frozen clock could still jump by a second.
 */
export const frozenNow = (session: { pauses?: Pause[] }, now: number): number => Math.max(now, session.pauses?.at(-1)?.from ?? 0);
