import { describe, expect, it } from 'vitest';
import { lastWeeks, perMonth, perWeek, weekDays } from '../src/ui/periods';

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime();

describe('periods of the Postępy summary', () => {
  it('weeks start on Monday and end with the current one, also on a Sunday', () => {
    const w = lastWeeks(2, new Date(2027, 0, 10, 23, 30)); // Sunday
    expect(w).toEqual([new Date(2026, 11, 28), new Date(2027, 0, 4)]);
    expect(weekDays(w[1]!)[6]).toEqual(new Date(2027, 0, 10));
  });

  it('days stay at midnight across the clock change', () => {
    for (const monday of lastWeeks(52, new Date(2027, 5, 1))) for (const d of weekDays(monday)) expect(d.getHours()).toBe(0);
  });

  it('counts per week: the first moment belongs, the next Monday does not', () => {
    const times = [at(2027, 1, 4, 0), at(2027, 1, 10, 23), at(2027, 1, 11, 0)];
    expect(perWeek(times, 2, new Date(2027, 0, 12)).map((p) => p.count)).toEqual([2, 1]);
  });

  it('counts per month over a year, oldest first', () => {
    const p = perMonth([at(2026, 2, 1), at(2027, 1, 31), at(2026, 1, 31)], new Date(2027, 0, 31));
    expect(p).toHaveLength(12);
    expect(p[0]).toEqual({ start: new Date(2026, 1, 1), count: 1 });
    expect(p[11]!.count).toBe(1);
  });
});
