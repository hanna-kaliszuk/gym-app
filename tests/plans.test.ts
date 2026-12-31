import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GymDB } from '../src/core/db/db';
import {
  addActivityToDay,
  addPlanItem,
  deleteActivity,
  archiveActivity,
  archiveExercise,
  addPlanToDay,
  archivePlan,
  activeExercises,
  activePlans,
  restorePlan,
  restoreActivity,
  createActivity,
  createOneOffActivity,
  createExercise,
  createPlan,
  deleteExercise,
  deletePlan,
  hasHistory,
  plansUsing,
  plansWith,
  removeActivityFromDay,
  removePlanFromDay,
  restoreExercise,
  savePlan,
  updateActivity,
  updateExercise,
  validateExercise,
  type ExerciseInput,
} from '../src/core/db/plans';
import { logSet, proposeTarget, startSession } from '../src/core/db/repo';
import { finishWorkout } from '../src/core/db/workout';
import { nextQueuedPlan } from '../src/core/domain/queue';
import { countedWorkouts } from '../src/core/domain/weekSummary';

let db: GymDB;
let n = 0;
beforeEach(async () => {
  db = new GymDB(`plans-${n++}`);
  await db.open();
});
afterEach(async () => {
  db.close();
  await db.delete();
});

const input = (over: Partial<ExerciseInput> = {}): ExerciseInput => ({
  name: 'Cable fly',
  type: 'weight',
  unilateral: false,
  lower: 8,
  upper: 12,
  increment: 2.5,
  ...over,
});

describe('exercise validation', () => {
  it('accepts a valid exercise', () => {
    expect(validateExercise(input(), [])).toEqual({});
  });

  it.each([
    [{ name: '  ' }, 'name'],
    [{ lower: 0 }, 'lower'],
    [{ lower: 8.5 }, 'lower'],
    [{ upper: 6 }, 'upper'],
    [{ increment: 0 }, 'increment'],
    [{ startLoad: -5 }, 'startLoad'],
  ] as [Partial<ExerciseInput>, string][])('%j → error in %s', (over, field) => {
    expect(Object.keys(validateExercise(input(over), []))).toEqual([field]);
  });

  it('names are unique (case- and diacritic-insensitive), except for itself', () => {
    const existing = [{ id: 'a', name: 'Cable Fly' }];
    expect(validateExercise(input({ name: 'cable  fly' }), existing).name).toBeDefined();
    expect(validateExercise(input(), existing, 'a')).toEqual({});
  });
});

describe('exercise library', () => {
  it('creates an exercise and adds it to chosen plans', async () => {
    const a = await createPlan(db, 'A', [1]);
    const b = await createPlan(db, 'B', [3]);
    const ex = await createExercise(db, input({ name: '  Cable   fly ' }), [
      { planId: a.id },
      { planId: b.id, sets: 4, restSec: 60 },
    ]);
    expect(ex.name).toBe('Cable fly');
    expect((await db.plans.get(a.id))!.items).toEqual([{ exerciseId: ex.id, sets: 3, restSec: 90 }]);
    expect((await db.plans.get(b.id))!.items).toEqual([{ exerciseId: ex.id, sets: 4, restSec: 60 }]);
  });

  it('rejects invalid input without side effects', async () => {
    const a = await createPlan(db, 'A');
    await expect(createExercise(db, input({ upper: 2 }), [{ planId: a.id }])).rejects.toThrow(/Górny limit/);
    expect(await db.exercises.count()).toBe(0);
    expect((await db.plans.get(a.id))!.items).toEqual([]);
  });

  it('editing limits changes the next proposal but keeps history', async () => {
    const plan = await createPlan(db, 'A');
    const ex = await createExercise(db, input({ startLoad: 20 }), [{ planId: plan.id }]);
    const s = await startSession(db, (await db.plans.get(plan.id))!, 0);
    for (let i = 0; i < 3; i++)
      await logSet(db, { sessionId: s.id, exerciseId: ex.id, startedAt: i * 100, endedAt: i * 100 + 30, load: 20, value: 12 });
    await finishWorkout(db, s.id, 1000);
    expect(await proposeTarget(db, (await db.exercises.get(ex.id))!)).toMatchObject({ load: 22.5, value: 8 });

    await updateExercise(db, ex.id, input({ upper: 15 })); // startLoad removed, upper raised
    const edited = (await db.exercises.get(ex.id))!;
    expect(edited.startLoad).toBeUndefined();
    expect(await proposeTarget(db, edited)).toMatchObject({ load: 20, value: 13 });
    expect(await db.sets.count()).toBe(3);
  });

  it('archiving removes the exercise from plans but keeps its history; restoring brings it back to the library', async () => {
    const a = await createPlan(db, 'A');
    const ex = await createExercise(db, input(), [{ planId: a.id }]);
    const s = await startSession(db, (await db.plans.get(a.id))!, 0);
    await logSet(db, { sessionId: s.id, exerciseId: ex.id, startedAt: 0, endedAt: 30, load: 20, value: 9 });
    await finishWorkout(db, s.id, 100);

    expect((await plansUsing(db, ex.id)).map((p) => p.name)).toEqual(['A']);
    await archiveExercise(db, ex.id);
    expect((await db.exercises.get(ex.id))!.archived).toBe(true);
    expect((await db.plans.get(a.id))!.items).toEqual([]);
    expect(await hasHistory(db, ex.id)).toBe(true);
    await expect(addPlanItem(db, a.id, ex.id)).rejects.toThrow();

    await restoreExercise(db, ex.id);
    await addPlanItem(db, a.id, ex.id);
    expect(await proposeTarget(db, (await db.exercises.get(ex.id))!)).toMatchObject({ load: 20, value: 10 });
  });

  it('deleting an exercise takes it out of the library, plans, sets and past workouts, which still count', async () => {
    const a = await createPlan(db, 'A');
    const fresh = await createExercise(db, input({ name: 'Fresh' }), [{ planId: a.id }]);
    await deleteExercise(db, fresh.id);
    expect(await db.exercises.get(fresh.id)).toBeUndefined();
    expect((await db.plans.get(a.id))!.items).toEqual([]);

    const used = await createExercise(db, input({ name: 'Used' }), [{ planId: a.id }]);
    const s = await startSession(db, (await db.plans.get(a.id))!, 0);
    await logSet(db, { sessionId: s.id, exerciseId: used.id, startedAt: 0, endedAt: 30, load: 20, value: 9 });
    await expect(deleteExercise(db, used.id)).rejects.toThrow(/trwającym treningu/);
    expect(await db.sets.count()).toBe(1);
    await finishWorkout(db, s.id, 100);

    const other = await createExercise(db, input({ name: 'Other' }), [{ planId: a.id }]);
    const s2 = await startSession(db, (await db.plans.get(a.id))!, 200);
    await logSet(db, { sessionId: s2.id, exerciseId: other.id, startedAt: 200, endedAt: 230, load: 20, value: 9 });
    await finishWorkout(db, s2.id, 300);

    await deleteExercise(db, used.id);
    expect(await db.exercises.get(used.id)).toBeUndefined();
    expect((await db.plans.get(a.id))!.items.map((i) => i.exerciseId)).toEqual([other.id]);
    expect((await db.sets.toArray()).map((x) => x.exerciseId)).toEqual([other.id]);
    expect((await db.sessions.get(s.id))!.exercises).toEqual([]);
    expect((await db.sessions.get(s2.id))!.exercises.map((e) => e.exerciseId)).toEqual([other.id]);
    expect(countedWorkouts(await db.sessions.toArray(), await db.sets.toArray())).toHaveLength(2);
  });
});

describe('plans', () => {
  it('create, rename, unique names', async () => {
    const a = await createPlan(db, 'Push');
    await expect(createPlan(db, 'push')).rejects.toThrow(/już istnieje/);
    await expect(createPlan(db, ' ')).rejects.toThrow(/Podaj nazwę/);
    await expect(createPlan(db, 'PUSH', [1])).rejects.toThrow(/już istnieje/);
    expect(await db.plans.count()).toBe(1); // refused = nothing saved, not even without its days
    expect((await createPlan(db, 'Pull', [4, 0, 4])).weekdays).toEqual([0, 4]);
    await savePlan(db, a.id, { ...a, name: 'Push day' });
    expect((await db.plans.get(a.id))!.name).toBe('Push day');
    await savePlan(db, a.id, { ...a, name: 'push DAY' }); // same plan, different case
  });

  it('weekdays put plans into the queue in weekday order', async () => {
    const a = await createPlan(db, 'A', [1]);
    const c = await createPlan(db, 'C', [6]);
    const x = await createPlan(db, 'X');
    expect(nextQueuedPlan(await db.plans.toArray(), [])?.id).toBe(a.id);
    await savePlan(db, x.id, { ...x, weekdays: [0] }); // Monday → now first in the queue
    expect(nextQueuedPlan(await db.plans.toArray(), [])?.id).toBe(x.id);
    await savePlan(db, x.id, x);
    await savePlan(db, a.id, { ...a, weekdays: [] });
    expect(nextQueuedPlan(await db.plans.toArray(), [])?.id).toBe(c.id);
  });

  it('added to a day keeps the others, each once, in the order of the week; not an archived plan', async () => {
    const a = await createPlan(db, 'A', [4]);
    await addPlanToDay(db, a.id, 0);
    await addPlanToDay(db, a.id, 0);
    expect((await db.plans.get(a.id))!.weekdays).toEqual([0, 4]);
    await archivePlan(db, a.id);
    await expect(addPlanToDay(db, a.id, 2)).rejects.toThrow(/planu/);
    await expect(addPlanToDay(db, 'none', 0)).rejects.toThrow(/planu/);
  });

  it('taken off one day keeps the others; off its only day it is outside the queue', async () => {
    const a = await createPlan(db, 'A', [0, 4]);
    await removePlanFromDay(db, a.id, 0);
    expect((await db.plans.get(a.id))!.weekdays).toEqual([4]);
    await removePlanFromDay(db, a.id, 2); // not its day
    await removePlanFromDay(db, a.id, 4);
    expect((await db.plans.get(a.id))!.weekdays).toEqual([]);
    expect(nextQueuedPlan(await db.plans.toArray(), [])).toBeNull();
    await expect(removePlanFromDay(db, 'none', 0)).rejects.toThrow(/planu/);
  });

  it('an exercise is added to a plan at the end, once', async () => {
    const p = await createPlan(db, 'P');
    const [e1, e2, e3] = await Promise.all(['One', 'Two', 'Three'].map((name) => createExercise(db, input({ name }))));
    for (const e of [e1, e2, e3]) await addPlanItem(db, p.id, e!.id);
    await expect(addPlanItem(db, p.id, e1!.id)).rejects.toThrow(/już jest w planie/);
    expect((await db.plans.get(p.id))!.items.map((i) => [i.exerciseId, i.sets, i.restSec])).toEqual([e1, e2, e3].map((e) => [e!.id, 3, 90]));
  });

  it('a plan in a workout cannot be deleted; its changes do not touch the workout', async () => {
    const p = await createPlan(db, 'P');
    const [e1, e2] = await Promise.all(['One', 'Two'].map((name) => createExercise(db, input({ name }))));
    await addPlanItem(db, p.id, e1!.id);
    await addPlanItem(db, p.id, e2!.id);
    const plan = (await db.plans.get(p.id))!;
    const s = await startSession(db, plan, 0);

    await expect(deletePlan(db, p.id)).rejects.toThrow(/w trakcie treningu/);
    await savePlan(db, p.id, { ...plan, items: plan.items.slice(1) });
    expect((await db.sessions.get(s.id))!.exercises.map((e) => e.exerciseId)).toEqual([e1!.id, e2!.id]);
  });

  it('deleting a plan keeps past workouts and their sets', async () => {
    const p = await createPlan(db, 'P', [2]);
    const e = await createExercise(db, input(), [{ planId: p.id }]);
    const s = await startSession(db, (await db.plans.get(p.id))!, 0);
    await logSet(db, { sessionId: s.id, exerciseId: e.id, startedAt: 0, endedAt: 30, load: 20, value: 9 });
    await finishWorkout(db, s.id, 100);
    await deletePlan(db, p.id);
    expect(await db.plans.count()).toBe(0);
    expect((await db.sessions.get(s.id))!.planName).toBe('P');
    expect(await db.sets.count()).toBe(1);
  });

  it('an archived plan is out of the queue, keeps its days, exercises and name, and comes back', async () => {
    const a = await createPlan(db, 'A', [0]);
    const b = await createPlan(db, 'B', [2]);
    const e = await createExercise(db, input(), [{ planId: a.id }]);
    const s = await startSession(db, (await db.plans.get(a.id))!, 0);
    await expect(archivePlan(db, a.id)).rejects.toThrow(/w trakcie treningu/);
    await finishWorkout(db, s.id, 100);

    await archivePlan(db, a.id);
    expect((await activePlans(db)).map((p) => p.id)).toEqual([b.id]);
    // B is the only one left, so its workout is the queued one.
    const next = await startSession(db, b, 200);
    expect(next.inQueue).toBe(true);
    await expect(createPlan(db, 'a')).rejects.toThrow(/w Archiwum/);
    await expect(savePlan(db, b.id, { ...b, name: 'A' })).rejects.toThrow(/w Archiwum/);

    await restorePlan(db, a.id);
    expect(await db.plans.get(a.id)).toMatchObject({ weekdays: [0], items: [{ exerciseId: e.id }] });
    expect((await activePlans(db)).length).toBe(2);
  });
});

describe('plans with an exercise', () => {
  it('by name; the ones in „Archiwum” only in `usedIn`', async () => {
    const made = [];
    for (const name of ['Plan 10', 'Łydki', 'Plan 2', 'Luz']) made.push(await createPlan(db, name));
    await createPlan(db, 'Inny');
    const e = await createExercise(db, input(), made.map((plan) => ({ planId: plan.id })));
    await archivePlan(db, made[1]!.id);
    expect(await plansWith(db, e.id)).toEqual({ inPlans: ['Luz', 'Plan 2', 'Plan 10'], usedIn: ['Luz', 'Łydki', 'Plan 2', 'Plan 10'] });
    expect(await plansWith(db, 'none')).toEqual({ inPlans: [], usedIn: [] });
  });
});

describe('the exercise library', () => {
  it('has only the exercises in use, by name', async () => {
    for (const name of ['Squat', 'Bench press', 'Deadlift']) await createExercise(db, input({ name }), []);
    const gone = await createExercise(db, input({ name: 'Cable row' }), []);
    await archiveExercise(db, gone.id);
    const names = async () => (await activeExercises(db)).map((e) => e.name);
    expect(await names()).toEqual(['Bench press', 'Deadlift', 'Squat']);
    await restoreExercise(db, gone.id);
    expect(await names()).toEqual(['Bench press', 'Cable row', 'Deadlift', 'Squat']);
  });
});

describe('activities', () => {
  it('create, edit, archive; validation', async () => {
    await expect(createActivity(db, { name: 'Yoga', weekdays: [] })).rejects.toThrow(/dzień/);
    await expect(createActivity(db, { name: '', weekdays: [1] })).rejects.toThrow(/nazwę/);
    await expect(createActivity(db, { name: 'Yoga', weekdays: [1], durationMin: 0 })).rejects.toThrow(/minut/);

    const a = await createActivity(db, { name: 'Yoga', weekdays: [5, 1, 1], durationMin: 30 });
    expect(a.weekdays).toEqual([1, 5]);
    await expect(createActivity(db, { name: 'yoga', weekdays: [2] })).rejects.toThrow(/już istnieje/);

    await updateActivity(db, a.id, { name: 'Yoga flow', weekdays: [2] });
    expect(await db.activities.get(a.id)).toEqual({ id: a.id, name: 'Yoga flow', weekdays: [2], archived: false });

    await db.activityChecks.put({ activityId: a.id, date: '2027-01-05', checkedAt: 1 });
    await deleteActivity(db, a.id);
    expect((await db.activities.get(a.id))!.archived).toBe(true);
    expect(await db.activityChecks.count()).toBe(1); // history kept
    await createActivity(db, { name: 'Yoga flow', weekdays: [3] }); // archived names can be reused
    await expect(restoreActivity(db, a.id)).rejects.toThrow(/aktywności/); // deleted, not archived
  });

  it('an archived activity comes back on its days; not when its name is taken; deleted from there for good', async () => {
    const a = await createActivity(db, { name: 'Yoga', weekdays: [1, 5], durationMin: 30 });
    await archiveActivity(db, a.id);
    expect(await db.activities.get(a.id)).toEqual({ ...a, archived: true, inArchive: true, archivedAt: expect.any(Number) });
    await expect(addActivityToDay(db, a.id, 2)).rejects.toThrow(/aktywności/);
    await restoreActivity(db, a.id);
    expect(await db.activities.get(a.id)).toEqual(a);

    await archiveActivity(db, a.id);
    const other = await createActivity(db, { name: 'yoga', weekdays: [2] });
    await expect(restoreActivity(db, a.id)).rejects.toThrow(/już istnieje/);
    await deleteActivity(db, other.id);
    await deleteActivity(db, a.id);
    expect(await db.activities.get(a.id)).toEqual({ ...a, archived: true });
  });

  it('one day more, one day less; off its only day it is deleted, history stays', async () => {
    const a = await createActivity(db, { name: 'Yoga', weekdays: [4], durationMin: 30 });
    await addActivityToDay(db, a.id, 1);
    await addActivityToDay(db, a.id, 1); // tapped twice
    expect(await db.activities.get(a.id)).toEqual({ ...a, weekdays: [1, 4] });
    await removeActivityFromDay(db, a.id, 4);
    expect(await db.activities.get(a.id)).toEqual({ ...a, weekdays: [1] });
    await db.activityChecks.put({ activityId: a.id, date: '2027-01-05', checkedAt: 1 });
    await removeActivityFromDay(db, a.id, 1);
    expect((await db.activities.get(a.id))!.archived).toBe(true);
    expect(await db.activityChecks.count()).toBe(1);
    await expect(addActivityToDay(db, a.id, 2)).rejects.toThrow(/aktywności/);
  });

  it('one-off activity: ticked off on its day only, never on the list of regular ones', async () => {
    const now = new Date(2027, 0, 5, 9).getTime();
    await createActivity(db, { name: 'Yoga', weekdays: [3] });
    expect(await createOneOffActivity(db, { name: ' ' }, now)).toMatch(/nazwę/);
    expect(await createOneOffActivity(db, { name: 'Kayak', durationMin: 0 }, now)).toMatch(/minut/);
    expect(await createOneOffActivity(db, { name: 'yoga' }, now)).toMatch(/już istnieje/);
    expect(await createOneOffActivity(db, { name: ' Kayak ', durationMin: 45 }, now)).toBeNull();
    expect(await createOneOffActivity(db, { name: 'kayak' }, now)).toMatch(/już istnieje/);
    const kayak = (await db.activities.toArray()).find((a) => a.name === 'Kayak')!;
    expect(kayak).toMatchObject({ weekdays: [], durationMin: 45, onceOn: '2027-01-05', archived: true });
    expect(await db.activityChecks.toArray()).toEqual([{ activityId: kayak.id, date: '2027-01-05', checkedAt: now }]);
    // Deleted: gone with its check-off, others stay; the name is free at once
    const yoga = (await db.activities.toArray()).find((a) => a.name === 'Yoga')!;
    await db.activityChecks.put({ activityId: yoga.id, date: '2027-01-05', checkedAt: now });
    await deleteActivity(db, kayak.id);
    expect((await db.activities.toArray()).map((a) => a.name)).toEqual(['Yoga']);
    expect((await db.activityChecks.toArray()).map((c) => c.activityId)).toEqual([yoga.id]);
    expect(await createOneOffActivity(db, { name: 'Kayak' }, now)).toBeNull();
    // The next day the name is free again, also for a regular one
    expect(await createOneOffActivity(db, { name: 'Kayak' }, now + 86_400_000)).toBeNull();
    await createActivity(db, { name: 'Kayak', weekdays: [1] });
  });
});

it('the date of archiving is saved, and gone after restoring', async () => {
  const plan = await createPlan(db, 'Góra');
  const planId = typeof plan === 'string' ? plan : plan.id;
  const ex = await createExercise(db, { name: 'Plank', type: 'time', unilateral: false, lower: 30, upper: 60, increment: 2.5 }, []);
  const exId = typeof ex === 'string' ? ex : ex.id;
  await archivePlan(db, planId);
  await archiveExercise(db, exId);
  expect((await db.plans.get(planId))!.archivedAt).toBeCloseTo(Date.now(), -4);
  expect((await db.exercises.get(exId))!.archivedAt).toBeCloseTo(Date.now(), -4);
  await restorePlan(db, planId);
  await restoreExercise(db, exId);
  expect((await db.plans.get(planId))!.archivedAt).toBeUndefined();
  expect((await db.exercises.get(exId))!.archivedAt).toBeUndefined();
});
