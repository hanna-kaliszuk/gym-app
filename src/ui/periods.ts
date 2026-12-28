import { lastDayOf, type Period, type Range } from '../core';

/** How the periods of Postępy are named; what they are is in the core (domain/periods.ts). */

export const RANGES: { id: Range; label: string }[] = [
  { id: 'week', label: 'Tydzień' },
  { id: 'month', label: 'Miesiąc' },
  { id: 'quarter', label: '3 mies.' },
  { id: 'year', label: 'Rok' },
];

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
  const b = lastDayOf(p);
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
