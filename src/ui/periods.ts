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

/** First moment of a range (midnight on a Monday). */
export function rangeStart(range: Range, now: Date): number {
  return lastWeeks(RANGES.find((r) => r.id === range)!.weeks, now)[0]!.getTime();
}
