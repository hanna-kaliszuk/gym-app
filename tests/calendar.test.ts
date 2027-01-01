import { describe, expect, it } from 'vitest';
import type { Session } from '../src/core';
import { calendarMonth, daysDone, recentWeeks } from '../src/core/domain/calendar';

const at = (y: number, m: number, d: number, h = 18) => new Date(y, m - 1, d, h).getTime();
const session = (id: string, startedAt: number, over: Partial<Session> = {}): Session => ({
  id,
  planId: 'p',
  planName: 'A',
  inQueue: true,
  queueWeekday: 0,
  status: 'done',
  startedAt,
  exercises: [],
  ...over,
});
const now = new Date(2026, 11, 28, 20); // a Monday

const days = daysDone(
  [
    session('a', at(2026, 12, 1)),
    session('b', at(2026, 12, 25, 9)),
    session('c', at(2026, 12, 25, 23)), // a second one on the same day
    session('no-sets', at(2026, 12, 7)),
    session('sets-deleted', at(2026, 12, 8), { setsDeleted: true }),
    session('running', at(2026, 12, 28), { status: 'active' }),
    session('november', at(2026, 11, 30, 23)),
  ],
  ['a', 'b', 'c', 'running', 'november'].map((sessionId) => ({ sessionId })),
  [{ date: '2026-12-22' }, { date: '2026-12-25' }, { date: '2026-12-25' }],
);

describe('days of the calendar', () => {
  it('tells a workout, an activity and both apart; only workouts that count', () => {
    expect(Object.fromEntries([...days].map(([k, d]) => [k, d.kind]))).toEqual({
      '2026-11-30': 'workout',
      '2026-12-01': 'workout',
      '2026-12-08': 'workout',
      '2026-12-22': 'activity',
      '2026-12-25': 'both',
    });
    expect(days.get('2026-12-25')).toEqual({ kind: 'both', workouts: 2, activities: 2 });
  });

  it('whole weeks from Monday, up to the present one; days after today are ahead', () => {
    const weeks = recentWeeks(days, now, 3);
    expect(weeks).toHaveLength(14);
    expect(recentWeeks(days, now, 6)).toHaveLength(27);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks[0]![0]!.key).toBe('2026-09-28');
    const last = weeks[13]!;
    expect(last.map((d) => d.key)).toEqual(['28', '29', '30', '31'].map((d) => `2026-12-${d}`).concat(['01', '02', '03'].map((d) => `2027-01-${d}`)));
    expect(last.map((d) => d.ahead)).toEqual([false, true, true, true, true, true, true]);
    expect(last[0]!.today).toBe(true);
    expect(weeks.flat().filter((d) => d.today)).toHaveLength(1);
    expect(weeks[12]!.map((d) => d.kind)).toEqual([null, 'activity', null, null, 'both', null, null]);
  });

  it('keeps every day once when the clocks change', () => {
    const keys = recentWeeks(new Map(), new Date(2026, 10, 2), 3).flat().map((d) => d.key);
    expect(new Set(keys).size).toBe(14 * 7);
  });

  it('a month: laid out by weekday, with its counts', () => {
    const month = calendarMonth(days, 0, now);
    expect(month.start).toEqual(new Date(2026, 11, 1));
    expect(month.weeks[0]!.map((d) => d?.date.getDate() ?? null)).toEqual([null, 1, 2, 3, 4, 5, 6]);
    expect(month.weeks.flat().filter(Boolean)).toHaveLength(31);
    // 1 and 8 December, two on the 25th; one of 30 November is not here
    expect(month).toMatchObject({ workouts: 4, activities: 3 });
  });

  it('has 4, 5 or 6 weeks, and its days to come are ahead', () => {
    const weeks = (y: number, m: number) => calendarMonth(new Map(), 0, new Date(y, m, 1)).weeks;
    expect([weeks(2027, 1), weeks(2027, 0), weeks(2027, 4)].map((w) => w.length)).toEqual([4, 5, 6]);
    const may = weeks(2027, 4).flat().filter((d) => d !== null);
    expect(may.map((d) => d.ahead)).toEqual([false, ...Array(30).fill(true)]);
  });

  it('earlier months, also of another year; nothing done = zeros', () => {
    expect(calendarMonth(days, 1, now)).toMatchObject({ start: new Date(2026, 10, 1), workouts: 1, activities: 0 });
    expect(calendarMonth(days, 12, now)).toMatchObject({ start: new Date(2025, 11, 1), workouts: 0, activities: 0 });
    expect(calendarMonth(new Map(), 0, now).weeks.flat().every((d) => d === null || d.kind === null)).toBe(true);
  });
});

it('the weeks always reach back over the whole period, from any day', () => {
  for (const months of [3, 6] as const)
    for (let d = 0; d < 366; d++) {
      const day = new Date(2027, 0, 1 + d);
      const first = recentWeeks(new Map(), day, months)[0]![0]!.date;
      expect(first <= new Date(day.getFullYear(), day.getMonth() - months, day.getDate() + 3)).toBe(true);
    }
});
