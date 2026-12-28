import { addDays, startOfWeek } from './dates';

/**
 * Calendar periods for Postępy: a Monday–Sunday week, a month, three months ending with the
 * current one, a year. `back` = how many such periods before the current one.
 */

export type Range = 'week' | 'month' | 'quarter' | 'year';

export interface PeriodChoice {
  range: Range;
  back: number;
}

export interface Period {
  start: Date;
  /** First moment after the period. */
  end: Date;
}

export function periodOf({ range, back }: PeriodChoice, now: Date): Period {
  const y = now.getFullYear();
  const m = now.getMonth();
  switch (range) {
    case 'week': {
      const start = addDays(startOfWeek(now), -7 * back);
      return { start, end: addDays(start, 7) };
    }
    case 'month':
      return { start: new Date(y, m - back, 1), end: new Date(y, m - back + 1, 1) };
    case 'quarter':
      return { start: new Date(y, m - 3 * back - 2, 1), end: new Date(y, m - 3 * back + 1, 1) };
    case 'year':
      return { start: new Date(y - back, 0, 1), end: new Date(y - back + 1, 0, 1) };
  }
}

export const inPeriod = (p: Period, t: number): boolean => t >= p.start.getTime() && t < p.end.getTime();

/** The last day that belongs to the period (`end` is already the next one). */
export const lastDayOf = (p: Period): Date => addDays(p.end, -1);

/** The choice that shows the month of `date`. */
export const monthChoice = (date: Date, now: Date): PeriodChoice => ({
  range: 'month',
  back: (now.getFullYear() - date.getFullYear()) * 12 + now.getMonth() - date.getMonth(),
});

/** The weeks a period touches (Monday first), 7 days each; days outside the period are null. */
export function weeksOf(p: Period): (Date | null)[][] {
  const weeks: (Date | null)[][] = [];
  for (let w = startOfWeek(p.start); w < p.end; w = addDays(w, 7))
    weeks.push(
      Array.from({ length: 7 }, (_, i) => {
        const d = addDays(w, i);
        return inPeriod(p, d.getTime()) ? d : null;
      }),
    );
  return weeks;
}
