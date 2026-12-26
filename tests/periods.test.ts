import { describe, expect, it } from 'vitest';
import { inPeriod, periodLabel, periodOf, weeksOf } from '../src/ui/periods';

const now = new Date(2027, 2, 31, 18); // Wednesday, 31 March 2027

describe('periods in Postępy', () => {
  it('current and earlier periods', () => {
    expect(periodOf({ range: 'week', back: 0 }, now)).toEqual({ start: new Date(2027, 2, 29), end: new Date(2027, 3, 5) });
    expect(periodOf({ range: 'week', back: 1 }, now)).toEqual({ start: new Date(2027, 2, 22), end: new Date(2027, 2, 29) });
    // From the 31st back to a shorter month
    expect(periodOf({ range: 'month', back: 1 }, now)).toEqual({ start: new Date(2027, 1, 1), end: new Date(2027, 2, 1) });
    expect(periodOf({ range: 'quarter', back: 0 }, now)).toEqual({ start: new Date(2027, 0, 1), end: new Date(2027, 3, 1) });
    expect(periodOf({ range: 'quarter', back: 1 }, now)).toEqual({ start: new Date(2026, 9, 1), end: new Date(2027, 0, 1) });
    expect(periodOf({ range: 'year', back: 1 }, now)).toEqual({ start: new Date(2026, 0, 1), end: new Date(2027, 0, 1) });
  });

  it('neighbouring periods neither overlap nor leave gaps, also across clock changes', () => {
    for (const range of ['week', 'month', 'quarter', 'year'] as const)
      for (let back = 0; back < 30; back++)
        expect(periodOf({ range, back: back + 1 }, now).end).toEqual(periodOf({ range, back }, now).start);
  });

  it('the first moment belongs, the end does not', () => {
    const p = periodOf({ range: 'month', back: 0 }, now);
    expect(inPeriod(p, p.start.getTime())).toBe(true);
    expect(inPeriod(p, p.end.getTime())).toBe(false);
  });

  it('labels in Polish', () => {
    const label = (range: 'week' | 'month' | 'quarter' | 'year', back = 0) => periodLabel(range, periodOf({ range, back }, now));
    expect(label('week', 1)).toBe('22–28 mar 2027');
    expect(label('month', 1)).toBe('luty 2027');
    expect(label('quarter')).toBe('sty – mar 2027');
    expect(label('week')).toBe('29 mar – 4 kwi 2027');
    expect(periodLabel('week', periodOf({ range: 'week', back: 0 }, new Date(2027, 0, 1)))).toBe('28 gru 2026 – 3 sty 2027');
    expect(periodLabel('quarter', periodOf({ range: 'quarter', back: 0 }, new Date(2027, 1, 1)))).toBe('gru 2026 – lut 2027');
    expect(label('year')).toBe('2027');
  });

  it('weeks of a month: Monday first, days of other months left out', () => {
    const weeks = weeksOf(periodOf({ range: 'month', back: 0 }, now));
    expect(weeks).toHaveLength(5);
    expect(weeks[0]![0]).toEqual(new Date(2027, 2, 1)); // a Monday
    expect(weeks[4]!.map((d) => d?.getDate() ?? null)).toEqual([29, 30, 31, null, null, null, null]);
    expect(weeksOf(periodOf({ range: 'year', back: 0 }, now)).flat().filter(Boolean)).toHaveLength(365);
  });
});
