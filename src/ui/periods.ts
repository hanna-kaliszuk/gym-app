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

export const RANGES: { id: Range; label: string }[] = [
  { id: 'week', label: 'Tydzień' },
  { id: 'month', label: 'Miesiąc' },
  { id: 'quarter', label: '3 mies.' },
  { id: 'year', label: 'Rok' },
];

// Calendar arithmetic (not milliseconds), so days stay right when the clocks change.
const plusDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const monday = (d: Date) => plusDays(d, -((d.getDay() + 6) % 7));

export function periodOf({ range, back }: PeriodChoice, now: Date): Period {
  const y = now.getFullYear();
  const m = now.getMonth();
  switch (range) {
    case 'week': {
      const start = plusDays(monday(now), -7 * back);
      return { start, end: plusDays(start, 7) };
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

const format = (options: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat('pl-PL', options);
  return (d: Date) => f.format(d);
};
const day = format({ day: 'numeric' });
const dayMonth = format({ day: 'numeric', month: 'short' });
const dayMonthYear = format({ day: 'numeric', month: 'short', year: 'numeric' });
const month = format({ month: 'short' });
const monthYear = format({ month: 'short', year: 'numeric' });
const longMonthYear = format({ month: 'long', year: 'numeric' });

/**
 * "22–28 mar 2027", "luty 2027", "sty – mar 2027", "2027". Put together here because browsers
 * format date ranges differently.
 */
export function periodLabel(range: Range, p: Period): string {
  const a = p.start;
  const b = plusDays(p.end, -1);
  const sameYear = a.getFullYear() === b.getFullYear();
  switch (range) {
    case 'week':
      if (a.getMonth() === b.getMonth()) return `${day(a)}–${dayMonthYear(b)}`;
      return `${(sameYear ? dayMonth : dayMonthYear)(a)} – ${dayMonthYear(b)}`;
    case 'month':
      return longMonthYear(a);
    case 'quarter':
      return `${(sameYear ? month : monthYear)(a)} – ${monthYear(b)}`;
    case 'year':
      return String(a.getFullYear());
  }
}

/** The weeks a period touches (Monday first), 7 days each; days outside the period are null. */
export function weeksOf(p: Period): (Date | null)[][] {
  const weeks: (Date | null)[][] = [];
  for (let w = monday(p.start); w < p.end; w = plusDays(w, 7))
    weeks.push(
      Array.from({ length: 7 }, (_, i) => {
        const d = plusDays(w, i);
        return inPeriod(p, d.getTime()) ? d : null;
      }),
    );
  return weeks;
}
