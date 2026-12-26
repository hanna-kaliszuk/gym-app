import { describe, expect, it } from 'vitest';
import { lastWeeks, rangeStart, weekDays } from '../src/ui/periods';

describe('date ranges in Postępy', () => {
  it('weeks start on Monday and end with the current one, also on a Sunday', () => {
    const w = lastWeeks(2, new Date(2027, 0, 10, 23, 30)); // Sunday
    expect(w).toEqual([new Date(2026, 11, 28), new Date(2027, 0, 4)]);
    expect(weekDays(w[1]!)[6]).toEqual(new Date(2027, 0, 10));
  });

  it('days stay at midnight across the clock change', () => {
    for (const monday of lastWeeks(52, new Date(2027, 5, 1))) for (const d of weekDays(monday)) expect(d.getHours()).toBe(0);
  });

  it('a range starts at midnight on a Monday', () => {
    const now = new Date(2027, 0, 12, 18); // Tuesday
    expect(rangeStart('week', now)).toBe(new Date(2027, 0, 11).getTime());
    expect(rangeStart('month', now)).toBe(new Date(2026, 11, 21).getTime());
  });
});
