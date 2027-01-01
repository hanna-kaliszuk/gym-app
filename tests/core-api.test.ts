import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Activity, Exercise, Plan, Session, SetLog } from '../src/core';
import { buildTrainingHome } from '../src/core/api/training';
import { buildWorkoutSummary, checkSetEntry, setEntryRules } from '../src/core/api/workout';
import { searchMatch } from '../src/core/api/archive';
import { buildDayPlans, matchesSearch } from '../src/core/api/plans';
import { formatSets, formatSetTargets } from '../src/ui/format';

/* The core API the screens use (src/core/index.ts): view data and input rules. */

const ex = (over: Partial<Exercise> = {}): Exercise => ({
  id: 'e1',
  name: 'Bench press',
  type: 'weight',
  unilateral: false,
  lower: 8,
  upper: 12,
  increment: 2.5,
  archived: false,
  createdAt: 0,
  ...over,
});
const MIN = 60_000;

describe('entering a set', () => {
  it('rules per exercise type', () => {
    expect(setEntryRules(ex())).toEqual({ loadOptional: false, valueKind: 'reps', loadStep: 2.5, valueStep: 1 });
    expect(setEntryRules(ex({ type: 'time', increment: 0 }))).toEqual({ loadOptional: true, valueKind: 'seconds', loadStep: 1, valueStep: 5 });
    expect(setEntryRules(ex({ type: 'bodyweight' })).loadOptional).toBe(true);
  });

  it('accepts Polish decimals; empty load only where optional; whole reps/seconds', () => {
    expect(checkSetEntry(ex(), '42,5', '10')).toEqual({ ok: true, result: { load: 42.5, value: 10 } });
    expect(checkSetEntry(ex(), '', '10')).toEqual({ ok: false, error: 'Wpisz ciężar', field: 'load' });
    expect(checkSetEntry(ex({ type: 'bodyweight' }), '', '12')).toEqual({ ok: true, result: { load: 0, value: 12 } });
    expect(checkSetEntry(ex(), '40', '8,5')).toEqual({ ok: false, error: 'Wpisz powtórzenia (liczba całkowita)', field: 'value' });
    expect(checkSetEntry(ex({ type: 'time' }), '', 'x')).toEqual({ ok: false, error: 'Wpisz sekundy (liczba całkowita)', field: 'value' });
    expect(checkSetEntry(ex(), '-5', '8')).toEqual({ ok: false, error: 'Wpisz ciężar', field: 'load' });
  });
});

describe('one day of the week', () => {
  const plan = (id: string, weekdays: Plan['weekdays'], createdAt = 0): Plan => ({ id, name: id, weekdays, items: [], createdAt });
  const activity = (name: string, weekdays: Activity['weekdays']): Activity => ({ id: name, name, weekdays, archived: false });

  it('what is on it, and what could be added to it', () => {
    const plans = [plan('Free', []), plan('Friday', [4]), plan('New', [0], 2), plan('Old', [0, 4], 1)];
    const activities = [activity('Yoga', [0, 2]), activity('Łyżwy', [0]), activity('Marsz', [0]), activity('Rower', [5])];
    const monday = buildDayPlans(0, plans, [], activities);
    expect(monday.plans.map((x) => x.plan.id)).toEqual(['Old', 'New']);
    expect(monday.plans[0]!.time.workouts).toBe(0);
    expect(monday.otherPlans.map((p) => p.id)).toEqual(['Friday', 'Free']);
    expect(monday.activities.map((a) => a.id)).toEqual(['Łyżwy', 'Marsz', 'Yoga']);
    expect(monday.otherActivities.map((a) => a.id)).toEqual(['Rower']);
  });
});

describe('workout summary', () => {
  const t0 = Date.UTC(2027, 0, 4, 17);
  const session: Session = {
    id: 's1',
    planId: 'p1',
    planName: 'Góra',
    inQueue: true,
    queueWeekday: 0,
    status: 'done',
    startedAt: t0,
    endedAt: t0 + 40 * MIN,
    warmupStartedAt: t0,
    warmupEndedAt: t0 + 5 * MIN,
    pauses: [{ from: t0 + 10 * MIN, to: t0 + 20 * MIN }],
    exercises: [
      { exerciseId: 'e1', plannedSets: 1, restSec: 90, target: { load: 40, value: 8 }, firstTime: false, startedAt: t0 + 5 * MIN, endedAt: t0 + 30 * MIN },
      { exerciseId: 'gone', plannedSets: 1, restSec: 90, target: { load: 10, value: 8 }, firstTime: false },
      { exerciseId: 'e2', plannedSets: 2, restSec: 90, target: { load: 5, value: 8 }, firstTime: false, skipped: true },
    ],
  };
  const set = (id: string, idx: number, from: number, to: number): SetLog => ({
    id,
    sessionId: 's1',
    exerciseId: 'e1',
    idx,
    startedAt: from,
    endedAt: to,
    load: 40,
    value: 8,
    restBeforeSec: null,
  });
  // the second set spans the pause: 9–21 min = 12 min minus 10 min of pause
  const sets = [set('b', 1, t0 + 9 * MIN, t0 + 21 * MIN), set('a', 0, t0 + 6 * MIN, t0 + 7 * MIN)];
  const exercises = new Map([
    ['e1', ex()],
    ['e2', ex({ id: 'e2', name: 'Row' })],
  ]);
  const v = buildWorkoutSummary(session, sets, exercises, new Set(['b']));

  it('times leave out pauses; pause time shown separately', () => {
    expect(v.totalSec).toBe(30 * 60);
    expect(v.totalMin).toBe(30);
    expect(v.pausedSec).toBe(10 * 60);
    expect(v.warmupSec).toBe(5 * 60);
    expect(v.exercises[0]!.durationSec).toBe(15 * 60);
    expect(v.exercises[0]!.sets.map((s) => s.durationSec)).toEqual([60, 2 * 60]);
  });

  it('an exercise left and continued later: its time leaves out the one done in between', () => {
    const at = (id: string, exerciseId: string, idx: number, min: number): SetLog => ({
      ...set(id, idx, t0 + min * MIN, t0 + (min + 1) * MIN),
      exerciseId,
    });
    const interrupted: Session = {
      ...session,
      pauses: [],
      exercises: [
        { ...session.exercises[0]!, startedAt: t0 + 5 * MIN, endedAt: t0 + 23 * MIN },
        { ...session.exercises[2]!, skipped: false, startedAt: t0 + 10 * MIN, endedAt: t0 + 13 * MIN },
      ],
    };
    const mixed = [at('1', 'e1', 0, 5), at('2', 'e2', 0, 10), at('3', 'e2', 1, 12), at('4', 'e1', 1, 20), at('5', 'e1', 2, 22)];
    const times = buildWorkoutSummary(interrupted, mixed, exercises, new Set()).exercises.map((e) => e.durationSec);
    expect(times).toEqual([(1 + 3) * 60, 3 * 60]);
  });

  it('sets in order, extra sets and records marked; missing exercises left out', () => {
    expect(v.setCount).toBe(2);
    expect(v.newRecordCount).toBe(1);
    expect(v.exercises.map((e) => e.exercise.id)).toEqual(['e1', 'e2']);
    expect(v.exercises[0]!.sets.map((s) => [s.set.id, s.extra, s.isRecord])).toEqual([
      ['a', false, false],
      ['b', true, true],
    ]);
    expect(v.exercises[1]).toMatchObject({ skipped: true, durationSec: null, sets: [] });
  });

  it('sets of the plan: extra ones, exercises added later and missing ones do not count', () => {
    expect(v.planned).toEqual({ done: 1, all: 3 }); // 'b' is an extra set of e1, e2 was skipped
    const added: Session = { ...session, exercises: [...session.exercises.slice(0, 1), { ...session.exercises[2]!, addedLater: true }] };
    expect(buildWorkoutSummary(added, [...sets, { ...set('c', 0, t0, t0), exerciseId: 'e2' }], exercises, new Set()).planned).toEqual({ done: 1, all: 1 });
  });

  it('one record of an exercise: the best of this workout, for assisted with the least assistance', () => {
    const own = [
      { ...set('a', 0, t0 + 1, t0 + 2), load: 40, value: 9 },
      { ...set('b', 1, t0 + 3, t0 + 4), load: 42.5, value: 8 },
      { ...set('c', 2, t0 + 5, t0 + 6), load: 42.5, value: 7 },
    ];
    const best = (type: Exercise['type'], ids: string[]) =>
      buildWorkoutSummary(session, own, new Map([['e1', ex({ type })], ['e2', ex({ id: 'e2' })]]), new Set(ids)).exercises.map((e) => e.bestRecord?.id ?? null);
    expect(best('weight', ['a', 'b'])).toEqual(['b', null]);
    expect(best('assisted', ['a', 'b'])).toEqual(['a', null]);
    expect(best('weight', [])).toEqual([null, null]); // the best set, but not a record
  });
});

describe('training start screen', () => {
  const now = new Date(2027, 0, 5, 9); // Tuesday
  const plan = (id: string, weekdays: Plan['weekdays'], items = 1): Plan =>
    ({ id, name: id.toUpperCase(), weekdays, items: Array.from({ length: items }, () => ({ exerciseId: 'e1', sets: 3, restSec: 90 })) }) as Plan;
  const base = {
    plans: [plan('a', [0, 6]), plan('b', [3]), plan('c', []), plan('empty', [5], 0)],
    sessions: [] as Session[],
    activities: [
      { id: 'walk', name: 'Spacer', weekdays: [1], archived: false } as Activity,
      { id: 'old', name: 'Stare', weekdays: [1], archived: true } as Activity,
    ],
    checks: [{ activityId: 'walk', date: '2027-01-05', checkedAt: 1 }],
    exercises: [ex()],
    sets: [] as SetLog[],
    lastExport: null,
    oldest: null,
    queueReset: null,
  };

  it('next training day, default plan, other plans with queue marking', () => {
    const h = buildTrainingHome(base, now);
    expect(h.activeWorkout).toBeNull();
    expect(h.hasPlans).toBe(true);
    // Tuesday → the next training day is Thursday; the queue's next plan is A (done on any day).
    expect(h.next).toEqual({ daysAway: 2, weekday: 3, planName: 'A' });
    expect(h.defaultPlan?.id).toBe('a');
    expect(h.otherPlans.map((o) => [o.plan.id, o.inQueue])).toEqual([
      ['a', true],
      ['b', false],
      ['c', false],
    ]); // the empty plan cannot be started
    expect(h.todaysActivities).toEqual([{ activity: base.activities[0], done: true }]);
    expect(h.backupReminder).toBeNull(); // nothing to back up yet
  });

  it('today: a workout to do, done, a day off, or no plan with a day', () => {
    const today = (over: Partial<typeof base>, at = now) => buildTrainingHome({ ...base, ...over }, at).today;
    const thursday = new Date(2027, 0, 7, 9);
    const done = { id: 'x', status: 'done', planId: 'c', inQueue: false, startedAt: thursday.getTime() } as Session;
    expect(today({})).toBe('rest'); // Tuesday
    expect(today({}, thursday)).toBe('todo');
    expect(today({ sessions: [{ ...done, status: 'active' }] }, thursday)).toBe('todo');
    expect(today({ sessions: [done] }, thursday)).toBe('done'); // also out of the queue
    expect(today({ sessions: [done] }, new Date(2027, 0, 8, 9))).toBe('rest'); // yesterday's does not count
    expect(today({ plans: base.plans.map((p) => ({ ...p, weekdays: [] })) })).toBe('unplanned');
  });

  it('activities: ones ticked off on a day they are not scheduled come after the scheduled ones', () => {
    const activity = (id: string, weekdays: Activity['weekdays'], archived = false): Activity => ({ id, name: id, weekdays, archived });
    const activities = [activity('swim', [4]), activity('bike', [0]), ...base.activities, activity('oldSwim', [4], true)];
    const at = (...ids: string[]) => ids.map((activityId) => ({ activityId, date: '2027-01-05', checkedAt: 1 }));
    const home = (checks: typeof base.checks) => {
      const h = buildTrainingHome({ ...base, activities, checks }, now);
      return [h.todaysActivities.map((t) => [t.activity.id, t.done]), h.otherActivities.map((a) => a.id)];
    };
    expect(home(at('swim', 'oldSwim'))).toEqual([[['walk', false], ['swim', true]], ['bike']]);
    // One-off: only on its day; unticked it can be picked again
    activities.push({ ...activity('kayak', [], true), onceOn: '2027-01-05' }, { ...activity('past', [], true), onceOn: '2027-01-04' });
    expect(home(at('kayak'))).toEqual([[['walk', false], ['kayak', true]], ['swim', 'bike']]);
    expect(home([])).toEqual([[['walk', false]], ['swim', 'bike', 'kayak']]);
    activities.splice(-2);
    expect(home([{ activityId: 'swim', date: '2027-01-04', checkedAt: 1 }])).toEqual([[['walk', false]], ['swim', 'bike']]);
  });

  it('an unfinished workout is returned; backup reminder once there is old data', () => {
    const active = { id: 's', status: 'active' } as Session;
    const h = buildTrainingHome({ ...base, sessions: [active], oldest: now.getTime() - 40 * 86_400_000 }, now);
    expect(h.activeWorkout).toBe(active);
    expect(h.backupReminder).toEqual({ everExported: false });
    const later = buildTrainingHome({ ...base, oldest: now.getTime() - 90 * 86_400_000, lastExport: now.getTime() - 31 * 86_400_000 }, now);
    expect(later.backupReminder).toEqual({ everExported: true });
  });
});

describe('search', () => {
  it('ignores case, spaces and Polish letters', () => {
    expect(matchesSearch('Lat pulldown', 'PULL')).toBe(true);
    expect(matchesSearch('Wiosłowanie', 'wioslo')).toBe(true);
    expect(matchesSearch('Squat', 'press')).toBe(false);
    expect(matchesSearch('Squat', '  ')).toBe(true);
  });

  it('says which part of the name matched', () => {
    const part = (name: string, query: string) => {
      const at = searchMatch(name, query);
      return at && name.slice(...at);
    };
    expect(part('Lat pulldown', ' PULL ')).toBe('pull');
    expect(part('Wiosłowanie', 'slo')).toBe('sło');
    expect(part('Lat  pulldown', 't p')).toBe('t  p');
    expect(part('Z\u0301abka', 'zab')).toBe('Z\u0301ab'); // a letter and its accent as two characters
    expect(part('Squat', 'press')).toBe(null);
    expect(part('Squat', ' ')).toBe(null);
  });
});

describe('sets in one line', () => {
  it('sets of one workout: the load is repeated only when it changes', () => {
    const sets = (...x: [number | null, number][]) => x.map(([load, value]) => ({ load, value }));
    expect(formatSets('weight', sets([40, 11], [40, 10], [42.5, 8]))).toBe('11, 10 × 40 kg · 8 × 42,5 kg');
    expect(formatSets('weight', sets([40, 10], [40, 10]))).toBe('10, 10 × 40 kg');
    expect(formatSets('assisted', sets([25, 6], [25, 5]))).toBe('6, 5 × wsp. 25 kg');
    expect(formatSets('time', sets([5, 40], [5, 35]))).toBe('40, 35 s × 5 kg');
    expect(formatSets('weight', sets([null, 8]))).toBe('8 × ? kg');
    expect(formatSets('time', sets([0, 40], [0, 35]))).toBe('40, 35 s');
    expect(formatSets('bodyweight', sets([0, 20], [0, 18]))).toBe('20, 18 powt.');
    expect(formatSets('weight', [{ load: 20, value: 11, side: 'L' }, { load: 20, value: 10, side: 'P' }])).toBe('L 11, P 10 × 20 kg'); // prettier-ignore
  });

  it('targets', () => {
    expect(formatSetTargets('weight', 40, [11, 10])).toBe('11, 10 × 40 kg');
    expect(formatSetTargets('time', 0, [35, 30])).toBe('35, 30 s');
    expect(formatSetTargets('bodyweight', 0, [12, 11])).toBe('12, 11 powt.');
    expect(formatSetTargets('weight', 40, [10, 10])).toBe('10 × 40 kg');
  });
});
