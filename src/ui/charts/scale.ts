/** "Nice" axis ticks: steps of 1, 2, 2.5 or 5 × 10ⁿ covering [min, max], about `count` ticks. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0];
  if (min === max) {
    const pad = Math.abs(min) * 0.1 || 1;
    min -= pad;
    max += pad;
  }
  const raw = (max - min) / Math.max(1, count - 1);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const start = Math.floor(min / step) * step;
  const end = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= end + step / 1e6; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return ticks;
}

export function linear(d0: number, d1: number, r0: number, r1: number): (v: number) => number {
  if (d0 === d1) return () => (r0 + r1) / 2;
  return (v) => r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);
}

/** Index of the point whose x is closest to `x` (points sorted by x). */
export function nearestIndex(xs: number[], x: number): number {
  let best = 0;
  for (let i = 1; i < xs.length; i++) if (Math.abs(xs[i]! - x) < Math.abs(xs[best]! - x)) best = i;
  return best;
}

const BIG_STEPS = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10_000];
const LOAD_STEPS = [0.25, 0.5, 1, 2.5, 5, ...BIG_STEPS]; // as plates go
const WHOLE_STEPS = [1, 2, 5, ...BIG_STEPS];

/**
 * Ticks for the small chart: at most four, with some room under the lowest value and above the
 * highest one. `whole` = only whole numbers (repetitions, seconds); `tight` = without that room.
 */
export function roomyTicks(min: number, max: number, whole: boolean, tight = false): number[] {
  // Values all the same: a tick about 10% up and down, not a scale that makes nothing look like much.
  const least = min === max ? Math.abs(min) * 0.1 : 0;
  const steps = whole ? WHOLE_STEPS : LOAD_STEPS;
  let ticks: number[] = [];
  for (const [i, step] of steps.entries()) {
    if ((steps[i + 1] ?? Infinity) <= least) continue;
    let from = Math.floor(min / step + 1e-9);
    let to = Math.ceil(max / step - 1e-9);
    const room = !tight || min === max;
    if (room && from > 0 && Math.abs(from * step - min) < 1e-9) from--;
    if (room && Math.abs(to * step - max) < 1e-9) to++;
    ticks = Array.from({ length: Math.min(to - from + 1, 5) }, (_, k) => Math.round((from + k) * step * 1e6) / 1e6);
    if (ticks.length <= 4) break;
  }
  return ticks;
}
