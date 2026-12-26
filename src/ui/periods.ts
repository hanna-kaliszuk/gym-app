/** Date ranges for the Postępy summary: whole Monday–Sunday weeks, the current one last. */

export type Range = 'week' | 'month' | 'quarter' | 'year';

export const RANGES: { id: Range; label: string; weeks: number }[] = [
  { id: 'week', label: 'Tydzień', weeks: 1 },
  { id: 'month', label: 'Miesiąc', weeks: 4 },
  { id: 'quarter', label: '3 mies.', weeks: 13 },
  { id: 'year', label: 'Rok', weeks: 52 },
];

// Calendar arithmetic (not milliseconds), so days stay right when the clocks change.
const plusDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** Mondays of the last `count` weeks, oldest first. */
export function lastWeeks(count: number, now: Date): Date[] {
  const monday = plusDays(now, -((now.getDay() + 6) % 7));
  return Array.from({ length: count }, (_, i) => plusDays(monday, -7 * (count - 1 - i)));
}

export const weekDays = (monday: Date): Date[] => Array.from({ length: 7 }, (_, i) => plusDays(monday, i));

export interface Period {
  start: Date;
  count: number;
}

const countBetween = (times: number[], from: Date, to: Date) => times.filter((t) => t >= from.getTime() && t < to.getTime()).length;

/** How many of `times` fall in each of the last `weeks` weeks. */
export function perWeek(times: number[], weeks: number, now: Date): Period[] {
  return lastWeeks(weeks, now).map((start) => ({ start, count: countBetween(times, start, plusDays(start, 7)) }));
}

/** The same for the last 12 calendar months (a year of weeks would not fit on a phone). */
export function perMonth(times: number[], now: Date): Period[] {
  return Array.from({ length: 12 }, (_, i) => {
    const start = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
    return { start, count: countBetween(times, start, new Date(start.getFullYear(), start.getMonth() + 1, 1)) };
  });
}
