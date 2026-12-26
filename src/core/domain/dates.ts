import type { Weekday } from '../db/types';

export const WEEKDAY_NAMES: readonly string[] = [
  'poniedziałek',
  'wtorek',
  'środa',
  'czwartek',
  'piątek',
  'sobota',
  'niedziela',
];

/** Monday-first weekday of a local date: 0 = Monday … 6 = Sunday. */
export function weekdayOf(d: Date): Weekday {
  return ((d.getDay() + 6) % 7) as Weekday;
}

/** Local calendar date as 'YYYY-MM-DD'. */
export function dateKey(d: Date): string {
  const pad = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

/** Monday 00:00 (local) of the week containing `d`. */
export function startOfWeek(d: Date): Date {
  return addDays(startOfDay(d), -weekdayOf(d));
}

export function sameDay(a: Date, b: Date): boolean {
  return dateKey(a) === dateKey(b);
}
