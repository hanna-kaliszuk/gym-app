import { describe, expect, it } from 'vitest';
import type { Activity, ActivityCheck, Plan, Session } from '../src/core/db/types';
import { formatDuration, formatNumber, parseNumber, stepLoad } from '../src/core/domain/numbers';
import { chartSeries, recordSetIds } from '../src/core/domain/records';
import { buildWorkoutHistory } from '../src/core/api/workout';
import { weekSummary, workoutsPerWeek } from '../src/core/domain/weekSummary';

describe('numbers', () => {
  it.each([
    ['42,5', 42.5],
    ['42.5', 42.5],
    [' 40 ', 40],
    ['0,25', 0.25],
    ['', null],
    ['abc', null],
    ['4,2,5', null],
    ['1e3', null],
  ])('parseNumber(%j) = %j', (input, expected) => {
    expect(parseNumber(input)).toBe(expected);
  });

  it('formats Polish-style', () => {
    expect(formatNumber(42.5)).toBe('42,5');
    expect(formatNumber(40)).toBe('40');
    expect(formatNumber(40.300000000000004)).toBe('40,3');
  });

  it('one step of a load: never below 0, without 40,300000000000004', () => {
    expect([stepLoad(40, 2.5), stepLoad(40, -2.5), stepLoad(1, -2.5), stepLoad(null, 2.5), stepLoad(null, -2.5)]).toEqual([42.5, 37.5, 0, 2.5, 0]);
    expect(stepLoad(40.1, 0.2)).toBe(40.3);
  });

  it('formats durations', () => {
    expect(formatDuration(75)).toBe('1:15');
    expect(formatDuration(5)).toBe('0:05');
    expect(formatDuration(3725)).toBe('1:02:05');
  });
});

const set = (id: string, sessionId: string, endedAt: number, load: number | null, value: number) => ({
  id,
  sessionId,
  endedAt,
  load,
  value,
});

describe('records (decision 8)', () => {
  it('heavier load, or more reps at the same load; first set is the baseline', () => {
    const sets = [
      set('a', 's1', 1, 40, 10),
      set('b', 's1', 2, 40, 9),
      set('c', 's2', 3, 40, 11), // more reps → record
      set('d', 's2', 4, 42.5, 8), // heavier → record
      set('e', 's3', 5, 42.5, 8), // equal → not a record
      set('f', 's3', 6, 40, 12), // lighter → not a record
    ];
    expect([...recordSetIds('weight', sets)]).toEqual(['c', 'd']);
  });

  it('assisted: less assistance is better', () => {
    const sets = [set('a', 's1', 1, 30, 8), set('b', 's2', 2, 25, 5), set('c', 's3', 3, 25, 6), set('d', 's4', 4, 30, 9)];
    expect([...recordSetIds('assisted', sets)]).toEqual(['b', 'c']);
  });

  it('time: longer is better at the same load', () => {
    const sets = [set('a', 's1', 1, 0, 30), set('b', 's2', 2, 0, 35)];
    expect([...recordSetIds('time', sets)]).toEqual(['b']);
  });
});

describe('chart series (decision 9)', () => {
  it('weight: working load (last set) per workout', () => {
    const { metric, points } = chartSeries('weight', [
      set('a', 's1', 1, 40, 10),
      set('b', 's1', 2, 42.5, 8),
      set('c', 's2', 3, 42.5, 9),
    ]);
    expect(metric).toBe('load');
    expect(points.map((p) => p.value)).toEqual([42.5, 42.5]);
  });

  it('bodyweight without load: best reps per workout', () => {
    const { metric, points } = chartSeries('bodyweight', [set('a', 's1', 1, 0, 10), set('b', 's1', 2, null, 12)]);
    expect(metric).toBe('reps');
    expect(points.map((p) => p.value)).toEqual([12]);
  });

  it('time: best seconds per workout', () => {
    const { metric, points } = chartSeries('time', [set('a', 's1', 1, 0, 30), set('b', 's1', 2, 0, 35)]);
    expect(metric).toBe('seconds');
    expect(points.map((p) => p.value)).toEqual([35]);
  });

  it('assisted: assistance per workout', () => {
    expect(chartSeries('assisted', [set('a', 's1', 1, 30, 6)]).metric).toBe('assistance');
  });
});

describe('week summary (decision 14)', () => {
  const plans: Plan[] = [
    { id: 'A', name: 'A', weekdays: [1], items: [], createdAt: 0 },
    { id: 'B', name: 'B', weekdays: [3], items: [], createdAt: 0 },
    { id: 'X', name: 'X', weekdays: [], items: [], createdAt: 0 },
  ];
  const session = (startedAt: Date, planId = 'A', inQueue = true): Session => ({
    id: String(startedAt.getTime()),
    planId,
    planName: planId,
    inQueue,
    queueWeekday: 1,
    status: 'done',
    startedAt: startedAt.getTime(),
    exercises: [],
  });
  const activities: Activity[] = [
    { id: 'y', name: 'Yoga', weekdays: [0, 2], archived: false },
    { id: 'old', name: 'Old', weekdays: [0], archived: true },
  ];
  /** One saved set for each workout. */
  const setsOf = (sessions: Session[]) => sessions.map((s) => ({ sessionId: s.id }));
  // Week Mon 2027-01-04 … Sun 2027-01-10.
  const now = new Date(2027, 0, 7, 12);

  it('counts workouts, training days, activities and shows the next plan', () => {
    const sessions = [session(new Date(2027, 0, 5)), session(new Date(2027, 0, 1))]; // one this week, one last week
    const checks: ActivityCheck[] = [
      { activityId: 'y', date: '2027-01-04', checkedAt: 0 },
      { activityId: 'y', date: '2026-12-30', checkedAt: 0 }, // last week
    ];
    const s = weekSummary(plans, sessions, setsOf(sessions), activities, checks, now);
    expect(s.workoutsDone).toBe(1);
    expect(s.workoutsPlanned).toBe(2);
    expect(s.activitiesPlanned).toBe(2);
    expect(s.activitiesDone).toBe(1);
    expect(s.nextPlan?.id).toBe('B');
  });

  it('the goal is met with as many workouts as training days, never without training days', () => {
    const [a, b, c] = [4, 5, 6].map((d) => session(new Date(2027, 0, d))) as [Session, Session, Session];
    const met = (sessions: Session[], of = plans) => weekSummary(of, sessions, setsOf(sessions), [], [], now).goalMet;
    expect(met([a])).toBe(false);
    expect(met([a, b])).toBe(true);
    expect(met([a, b, c])).toBe(true);
    expect(met([a], [])).toBe(false);
  });

  it('days of the week: trained, still ahead, today', () => {
    const marks = (sessions: Session[], at = now, sets = setsOf(sessions)) =>
      weekSummary(plans, sessions, sets, [], [], at)
        .days.map((d) => (d.trained ? 'T' : d.ahead ? 'a' : '-') + (d.today ? '!' : ''))
        .join(' ');
    // Training days: Tuesday and Thursday. Thursday noon; Tuesday was missed, so it is not marked.
    expect(marks([])).toBe('- - - a! - - -');
    expect(marks([], new Date(2027, 0, 4, 8))).toBe('-! a - a - - -');
    // A workout on any day counts; last week's does not.
    expect(marks([session(new Date(2027, 0, 4)), session(new Date(2026, 11, 31))])).toBe('T - - a! - - -');
    expect(marks([session(new Date(2027, 0, 7, 9))])).toBe('- - - T! - - -');
    // Finished without any set: no tick, but today's workout is no longer ahead.
    expect(marks([session(new Date(2027, 0, 7, 9))], now, [])).toBe('- - - -! - - -');
    // An unfinished workout changes nothing.
    expect(marks([{ ...session(new Date(2027, 0, 7, 9)), status: 'active' }])).toBe('- - - a! - - -');
  });

  it('history: finished workouts, newest first; one without sets is listed but does not count', () => {
    const [older, empty] = [session(new Date(2027, 0, 4)), session(new Date(2027, 0, 5))];
    const active: Session = { ...session(new Date(2027, 0, 6)), status: 'active' };
    const history = buildWorkoutHistory([older, empty, active], setsOf([older, older, active]));
    expect(history.map((h) => [h.session.id, h.setCount, h.counts])).toEqual([
      [empty.id, 0, false],
      [older.id, 2, true],
    ]);
  });

  it('workouts per week, oldest first', () => {
    const sessions = [session(new Date(2027, 0, 5)), session(new Date(2027, 0, 6)), session(new Date(2027, 0, 1))];
    expect(workoutsPerWeek(sessions, setsOf(sessions), 3, now).map((w) => w.count)).toEqual([0, 1, 2]);
  });

  it('a workout without any set does not count, but still moves the queue', () => {
    const trained = session(new Date(2027, 0, 4));
    const empty = session(new Date(2027, 0, 5));
    const s = weekSummary(plans, [trained, empty], setsOf([trained]), activities, [], now);
    expect(s.workoutsDone).toBe(1);
    expect(workoutsPerWeek([trained, empty], setsOf([trained]), 1, now)[0]!.count).toBe(1);
    expect(weekSummary(plans, [empty], [], activities, [], now)).toMatchObject({ workoutsDone: 0, nextPlan: { id: 'B' } });
  });
});

describe('newId', () => {
  it('works without crypto.randomUUID (plain http on the local network)', async () => {
    const { newId } = await import('../src/core/db/db');
    const original = crypto.randomUUID;
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true });
    try {
      const ids = new Set(Array.from({ length: 1000 }, () => newId()));
      expect(ids.size).toBe(1000);
      for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    } finally {
      Object.defineProperty(crypto, 'randomUUID', { value: original, configurable: true });
    }
  });
});

describe('Polish plurals', async () => {
  const { plural } = await import('../src/core/domain/numbers');
  it.each([
    [0, 'treningów'], [1, 'trening'], [2, 'treningi'], [4, 'treningi'], [5, 'treningów'],
    [12, 'treningów'], [14, 'treningów'], [22, 'treningi'], [25, 'treningów'], [112, 'treningów'], [123, 'treningi'],
  ])('%i → %s', (n, word) => {
    expect(plural(n, 'trening', 'treningi', 'treningów')).toBe(word);
  });
});
