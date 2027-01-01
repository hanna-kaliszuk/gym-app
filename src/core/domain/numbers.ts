import { T } from '../texts';

/** Parses user input like "42,5", "42.5", " 40 " → number. Returns null if invalid. */
export function parseNumber(input: string): number | null {
  const s = input.trim().replace(/\s+/g, '').replace(',', '.');
  if (!/^-?\d+(\.\d+)?$|^-?\.\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Formats a number as the language writes it: 42.5 → "42,5" in Polish, 40 → "40". */
export function formatNumber(n: number, maxDecimals = 2): string {
  const factor = 10 ** maxDecimals;
  const rounded = Math.round(n * factor) / factor;
  return String(rounded).replace('.', T.decimalMark);
}

/** Rounds a load to avoid float drift (40 + 2.5 + 2.5 …). */
export function roundLoad(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/** One tap on − or +: never below 0. A load not known yet counts as 0. */
export const stepLoad = (load: number | null, step: number): number => Math.max(0, roundLoad((load ?? 0) + step));

export function sameLoad(a: number | null | undefined, b: number | null | undefined): boolean {
  return Math.abs((a ?? 0) - (b ?? 0)) < 1e-6;
}

/** 75 → "1:15", 3725 → "1:02:05". Negative values are formatted as their absolute value. */
export function formatDuration(totalSec: number): string {
  const s = Math.floor(Math.abs(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (x: number) => String(x).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

/**
 * Polish plural form: plural(1, 'trening', 'treningi', 'treningów') → 'trening';
 * 2–4 (but not 12–14) → 'treningi'; otherwise (0, 5–21, 25…) → 'treningów'.
 */
export function plural(n: number, one: string, few: string, many: string): string {
  if (n === 1) return one;
  const d = n % 10;
  const dd = n % 100;
  return d >= 2 && d <= 4 && (dd < 12 || dd > 14) ? few : many;
}
