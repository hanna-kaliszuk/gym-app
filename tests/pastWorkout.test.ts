import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Exercise, Plan, Session } from '../src/core';
import { buildWorkoutSummary } from '../src/core/api/workout';
import { GymDB } from '../src/core/db/db';
import { pastWorkoutDraft, savePastWorkout, type PastWorkoutInput } from '../src/core/db/pastWorkout';
import { proposeTarget } from '../src/core/db/repo';
import { daysDone } from '../src/core/domain/calendar';
import { dayHistory } from '../src/core/domain/dayHistory';
import { exerciseChart } from '../src/core/domain/exerciseChart';
import { planTime } from '../src/core/domain/planTime';
import { nextInQueue } from '../src/core/domain/queue';
import { recordSetIds } from '../src/core/domain/records';
import { goalProgress } from '../src/core/domain/weekGoals';

const at = (d: number, h = 0, m = 0) => new Date(2026, 11, d, h, m).getTime();
const now = at(28, 20); // Monday

const exercise = (id: string, over: Partial<Exercise> = {}): Exercise => ({
  id, name: id, type: 'weight', unilateral: false, lower: 8, upper: 12, increment: 2.5, archived: false, createdAt: 0, ...over,
});
const plan = (id: string, weekdays: Plan['weekdays'], ids: string[]): Plan => ({
  id, name: `Plan ${id}`, weekdays, items: ids.map((exerciseId) => ({ exerciseId, sets: 2, restSec: 90 })), createdAt: 0,
});

let db: GymDB;
let n = 0;
beforeEach(async () => {
  db = new GymDB(`past-${n++}`);
  await db.exercises.bulkAdd([exercise('squat'), exercise('lunge', { unilateral: true }), exercise('plank', { type: 'time' })]);
  await db.plans.bulkAdd([plan('A', [0], ['squat', 'lunge', 'plank']), plan('B', [2], ['squat'])]);
});
afterEach(() => db.delete());

const save = (over: Partial<PastWorkoutInput> = {}) =>
  savePastWorkout(
    db,
    { planId: 'A', date: '2026-12-14', minutes: null, results: { squat: [{ load: 50, value: 9 }, { load: 50, value: 8 }] }, ...over },
    now,
  );
const nextPlan = async () => nextInQueue(await db.plans.toArray(), await db.sessions.toArray())?.plan.id;

describe('what is saved', () => {
  it('results in the order of the plan, sides in turns, skipped exercises; and no times', async () => {
    const s = await save({
      results: { lunge: [{ load: 10, value: 8 }, { load: 10, value: 7 }], squat: [{ load: 50, value: 9 }] },
    });
    expect(s).toMatchObject({ planName: 'Plan A', status: 'done', startedAt: at(14, 12), addedLater: true });
    expect(s).not.toHaveProperty('endedAt');
    expect(s.exercises.map((e) => [e.exerciseId, !!e.skipped])).toEqual([['squat', false], ['lunge', false], ['plank', true]]);
    const sets = await db.sets.orderBy('[exerciseId+endedAt]').toArray();
    expect(sets.map((x) => [x.exerciseId, x.idx, x.side, x.value, x.restBeforeSec])).toEqual([
      ['lunge', 0, 'L', 8, null],
      ['lunge', 1, 'P', 7, null],
      ['squat', 0, undefined, 9, null],
    ]);
  });

  it('the summary, the day and the time of the plan show no invented values', async () => {
    const s = await save();
    const sets = await db.sets.toArray();
    const exercises = new Map((await db.exercises.toArray()).map((e) => [e.id, e]));
    const summary = buildWorkoutSummary(s, sets, exercises, new Set());
    expect(summary).toMatchObject({ timesKnown: false, totalSec: null, totalMin: null, warmupSec: null, pausedSec: 0, setCount: 2 });
    expect(summary.exercises.map((e) => e.durationSec)).toEqual([null, null, null]);
    expect(dayHistory('2026-12-14', [s], sets, [], []).workouts).toMatchObject([{ minutes: null, setCount: 2 }]);
    expect(planTime('A', [s]).workouts).toBe(0);
  });

  it('a length that is remembered is shown and counts for the plan', async () => {
    const s = await save({ minutes: 50 });
    const summary = buildWorkoutSummary(s, await db.sets.toArray(), new Map(), new Set());
    expect(summary).toMatchObject({ timesKnown: false, totalSec: 3000 });
    expect(planTime('A', [s])).toEqual({ minutes: 50, workouts: 1 });
  });

  it('two on one day keep their order; this morning is not in the future', async () => {
    const first = await save();
    const second = await save();
    expect(first).toMatchObject({ startedAt: at(14, 12) });
    expect(second.startedAt).not.toBe(first.startedAt);
    const morning = at(28, 9);
    const today = await savePastWorkout(db, { planId: 'B', date: '2026-12-28', minutes: null, results: { squat: [{ load: 1, value: 1 }] } }, morning);
    expect(today.startedAt).toBe(morning);
  });

  it('refuses wrong input and then saves nothing', async () => {
    const bad = (over: Partial<PastWorkoutInput>, message: string) => expect(save(over)).rejects.toThrow(message);
    await bad({ date: '2026-12-29' }, 'jeszcze nie nadszedł');
    await bad({ minutes: NaN }, 'Wpisz czas w minutach');
    await bad({ minutes: 0 }, 'Wpisz czas w minutach');
    await bad({ planId: 'none' }, 'Nie ma takiego planu');
    await bad({ results: {} }, 'co najmniej jednego');
    await bad({ results: { squat: [] } }, 'co najmniej jednego');
    for (const set of [{ load: -1, value: 8 }, { load: NaN, value: 8 }, { load: 50, value: 8.5 }, { load: 50, value: -1 }])
      await bad({ results: { squat: [set] } }, 'Nieprawidłowy wynik');
    expect([await db.sessions.count(), await db.sets.count()]).toEqual([0, 0]);
  });
});

describe('what it counts for', () => {
  it('the calendar, the goal, the chart and the records, in their place in time', async () => {
    const later = await save({ date: '2026-12-21', results: { squat: [{ load: 55, value: 8 }] } });
    const earlier = await save({ date: '2026-12-14', results: { squat: [{ load: 60, value: 8 }] } });
    const sessions = await db.sessions.toArray();
    const sets = await db.sets.toArray();
    expect([...daysDone(sessions, sets, []).keys()].sort()).toEqual(['2026-12-14', '2026-12-21']);
    expect(goalProgress(sessions, sets, [], 1, new Date(now)).streak).toBe(2);
    const chart = exerciseChart('weight', sets, sessions, 3, new Date(now));
    expect(chart.points.map((p) => [p.sessionId, p.value])).toEqual([[earlier.id, 60], [later.id, 55]]);
    // Once the heavier one is known to be earlier, the later one is no record.
    expect(recordSetIds('weight', sets).size).toBe(0);
  });

  it('the next target follows only the newest workout', async () => {
    const squat = (await db.exercises.get('squat'))!;
    await save({ date: '2026-12-21', results: { squat: [{ load: 55, value: 9 }, { load: 55, value: 8 }] } });
    const target = await proposeTarget(db, squat, 2);
    expect(target).toMatchObject({ load: 55, setValues: [10, 9], firstTime: false });
    await save({ date: '2026-12-14', results: { squat: [{ load: 70, value: 12 }, { load: 70, value: 12 }] } });
    expect(await proposeTarget(db, squat, 2)).toEqual(target);
  });
});

describe('queue', () => {
  it('moves only if it was the turn of that plan', async () => {
    expect(await nextPlan()).toBe('A');
    expect((await save({ planId: 'B', date: '2026-12-16' })).inQueue).toBe(false); // A was next
    expect(await nextPlan()).toBe('A');
    expect(await save({ date: '2026-12-21' })).toMatchObject({ inQueue: true, queueWeekday: 0 });
    expect(await nextPlan()).toBe('B');
  });

  it('one from before the last workout changes nothing in what is next', async () => {
    const real: Session = { ...(await save({ planId: 'A', date: '2026-12-21' })) };
    expect(await nextPlan()).toBe('B');
    const old = await save({ planId: 'A', date: '2026-12-07' });
    expect(old.inQueue).toBe(true); // then it was the turn of A
    expect(old.startedAt).toBeLessThan(real.startedAt);
    expect(await nextPlan()).toBe('B');
  });
});

describe('what to start from', () => {
  it('the results from the time before that day, also of another plan; never later ones', async () => {
    await save({ planId: 'B', date: '2026-12-09', results: { squat: [{ load: 45, value: 10 }, { load: 45, value: 9 }] } });
    await save({ date: '2026-12-21', results: { squat: [{ load: 60, value: 8 }], lunge: [{ load: 10, value: 8 }] } });
    const draft = await pastWorkoutDraft(db, 'A', '2026-12-14');
    expect(draft?.planName).toBe('Plan A');
    expect(draft?.exercises.map((e) => [e.exercise.id, e.plannedSets, e.sets])).toEqual([
      ['squat', 2, [{ load: 45, value: 10 }, { load: 45, value: 9 }]],
      ['lunge', 2, []],
      ['plank', 2, []],
    ]);
    expect((await pastWorkoutDraft(db, 'A', '2026-12-28'))?.exercises[1]!.sets).toEqual([{ load: 10, value: 8, side: 'L' }]);
    expect(await pastWorkoutDraft(db, 'none', '2026-12-14')).toBeNull();
  });
});
