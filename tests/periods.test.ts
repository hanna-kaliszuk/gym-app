import { describe, expect, it } from 'vitest';
import { exerciseInPeriod } from '../src/core/api/progress';
import { workoutsInPeriod, type WorkoutHistoryItem } from '../src/core/api/workout';
import { inPeriod, lastDayOf, monthChoice, periodOf, weeksOf } from '../src/core/domain/periods';
import { periodLabel } from '../src/ui/periods';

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

describe('moving between periods', () => {
  it('the last day belongs to the period', () => {
    expect(lastDayOf(periodOf({ range: 'month', back: 1 }, now))).toEqual(new Date(2027, 1, 28));
  });

  it('from a year to one of its months, also in an earlier year', () => {
    expect(monthChoice(new Date(2027, 2, 1), now)).toEqual({ range: 'month', back: 0 });
    for (const month of [new Date(2027, 0, 1), new Date(2026, 11, 1), new Date(2025, 5, 1)])
      expect(periodOf(monthChoice(month, now), now).start).toEqual(month);
  });
});

describe('workouts of a period', () => {
  const item = (id: string, at: Date, counts = true): WorkoutHistoryItem => ({
    session: { id, planId: 'p', planName: 'P', inQueue: true, queueWeekday: null, status: 'done', startedAt: at.getTime(), exercises: [] },
    setCount: counts ? 3 : 0,
    counts,
  });
  const ids = (items: WorkoutHistoryItem[] = []) => items.map((h) => h.session.id);
  // Newest first, as the history comes.
  const history = [
    item('evening', new Date(2027, 2, 10, 19)),
    item('morning', new Date(2027, 2, 10, 7)),
    item('empty', new Date(2027, 2, 5, 12), false),
    item('first moment', new Date(2027, 2, 1)),
    item('last moment before', new Date(2027, 1, 28, 23, 59, 59, 999)),
  ];

  it('one without sets is listed, but neither counted nor on the calendar', () => {
    const march = workoutsInPeriod(history, { range: 'month', back: 0 }, now);
    expect(ids(march.listed)).toEqual(['evening', 'morning', 'empty', 'first moment']);
    expect(march.count).toBe(3);
    expect([...march.byDay.keys()]).toEqual(['2027-03-10', '2027-03-01']);
  });

  it('two workouts on one day stay together, newest first', () => {
    expect(ids(workoutsInPeriod(history, { range: 'month', back: 0 }, now).byDay.get('2027-03-10'))).toEqual(['evening', 'morning']);
  });

  it('a workout just before midnight belongs to the earlier period', () => {
    expect(ids(workoutsInPeriod(history, { range: 'month', back: 1 }, now).listed)).toEqual(['last moment before']);
  });

  it('an empty period still knows the oldest workout; no history has none', () => {
    const april = workoutsInPeriod(history, { range: 'month', back: 0 }, new Date(2027, 3, 2));
    expect(april).toMatchObject({ listed: [], count: 0, oldest: new Date(2027, 1, 28, 23, 59, 59, 999).getTime() });
    expect(april.byDay.size).toBe(0);
    expect(workoutsInPeriod([], { range: 'year', back: 0 }, now).oldest).toBeNull();
  });
});

describe('an exercise in a period', () => {
  it('keeps the points and history of that period, in their order', () => {
    const at = (m: number, d: number) => new Date(2027, m, d, 18).getTime();
    const point = (sessionId: string, date: number) => ({ sessionId, date, value: 40, record: false });
    const entry = (sessionId: string, date: number) => ({ sessionId, date, planName: 'P', sets: [] });
    const data = {
      points: [point('a', at(1, 20)), point('b', at(2, 3)), point('c', at(2, 9))],
      history: [entry('c', at(2, 9)), entry('b', at(2, 3)), entry('a', at(1, 20))],
    };
    const march = exerciseInPeriod(data, { range: 'month', back: 0 }, now);
    expect(march.points.map((p) => p.sessionId)).toEqual(['b', 'c']);
    expect(march.history.map((h) => h.sessionId)).toEqual(['c', 'b']);
    expect(exerciseInPeriod(data, { range: 'month', back: 2 }, now)).toEqual({ points: [], history: [] });
  });
});
