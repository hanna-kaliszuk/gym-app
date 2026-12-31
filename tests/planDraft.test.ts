import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GymDB } from '../src/core/db/db';
import { archiveExercise, createExercise, createPlan, deletePlan, savePlan } from '../src/core/db/plans';
import { startSession } from '../src/core/db/repo';
import type { PlanItem } from '../src/core/db/types';
import { finishWorkout } from '../src/core/db/workout';
import { draftChanged, draftOf, orderChanged, REST_LIMITS, SETS_LIMITS, withChange, withExercise, withMoved, withoutExercise } from '../src/core/domain/planDraft';

const item = (exerciseId: string, sets = 3, restSec = 90): PlanItem => ({ exerciseId, sets, restSec });
const ids = (items: PlanItem[]) => items.map((i) => i.exerciseId).join('');

describe('a plan not saved yet', () => {
  const abc = [item('a'), item('b'), item('c')];

  it('exercises: added at the end, each once, with 3 sets and 1:30 of rest; taken out; moved', () => {
    expect(withExercise(abc, 'd').at(-1)).toEqual(item('d'));
    expect(withExercise(abc, 'a')).toBe(abc);
    expect(ids(withoutExercise(abc, 'b'))).toBe('ac');
    expect(ids(withMoved(abc, 2, 0))).toBe('cab');
    expect(ids(withMoved(abc, 0, 2))).toBe('bca');
    expect(withMoved(abc, 0, 3)).toBe(abc);
    expect(ids(abc)).toBe('abc'); // the list given is never changed
  });

  it('sets and rest stay within their limits', () => {
    expect(withChange(abc, 'b', { sets: 5 })[1]).toEqual(item('b', 5, 90));
    expect(withChange(abc, 'b', { sets: 0, restSec: -10 })[1]).toEqual(item('b', 1, 0));
    expect(withChange(abc, 'b', { sets: 99, restSec: 9999 })[1]).toEqual(item('b', 20, 900));
    // The window of an exercise offers the same ones.
    expect(SETS_LIMITS).toEqual({ min: 1, max: 20, step: 1 });
    expect(REST_LIMITS).toEqual({ min: 0, max: 900, step: 15 });
  });

  it('knows if there is anything to save: put back as it was, there is not', () => {
    const saved = { name: 'Góra', weekdays: [0, 4] as (0 | 4)[], items: abc };
    expect(draftChanged({ ...saved, name: 'Góra ', weekdays: [4, 0] }, saved)).toBe(false);
    expect(draftChanged({ ...saved, name: 'Dół' }, saved)).toBe(true);
    expect(draftChanged({ ...saved, weekdays: [0] }, saved)).toBe(true);
    const moved = withMoved(abc, 0, 1);
    expect(draftChanged({ ...saved, items: moved }, saved)).toBe(true);
    expect(draftChanged({ ...saved, items: withMoved(moved, 0, 1) }, saved)).toBe(false);
  });

  it('adding or taking out an exercise is not a change of the order', () => {
    expect(orderChanged(abc, [item('a'), item('c'), item('d')])).toBe(false);
    expect(orderChanged(abc, [item('c'), item('a')])).toBe(true);
  });
});

describe('saving it, all at once', () => {
  let db: GymDB;
  let n = 0;
  const exercise = async (name: string) =>
    (await createExercise(db, { name, type: 'weight', unilateral: false, lower: 8, upper: 12, increment: 2.5 })).id;
  beforeEach(async () => {
    db = new GymDB(`draft-${n++}`);
    await db.open();
  });
  afterEach(async () => {
    db.close();
    await db.delete();
  });

  it('a new plan with its days and exercises; refused, nothing of it is saved', async () => {
    const [a, b] = [await exercise('A'), await exercise('B')];
    await archiveExercise(db, b);
    const plan = await createPlan(db, ' Góra ', [4, 0], [item(a, 4, 120), item(a), item(b), item('gone')]);
    expect(await db.plans.toArray()).toEqual([expect.objectContaining({ name: 'Góra', weekdays: [0, 4], items: [item(a, 4, 120)] })]);
    await expect(createPlan(db, 'góra', [1], [item(a)])).rejects.toThrow(/już istnieje/);
    expect(await db.plans.toArray()).toEqual([plan]);
  });

  it('a changed plan: everything or nothing', async () => {
    const [a, b] = [await exercise('A'), await exercise('B')];
    await createPlan(db, 'Dół');
    const plan = await createPlan(db, 'Góra', [0], [item(a)]);
    await savePlan(db, plan.id, { name: 'Góra 2', weekdays: [3, 1], items: [item(b, 5), item(a)] });
    const saved = (await db.plans.get(plan.id))!;
    expect(saved).toEqual({ ...plan, name: 'Góra 2', weekdays: [1, 3], items: [item(b, 5), item(a)] });
    await expect(savePlan(db, plan.id, { name: 'dół', weekdays: [], items: [] })).rejects.toThrow(/już istnieje/);
    expect(await db.plans.get(plan.id)).toEqual(saved);
    await savePlan(db, plan.id, { ...draftOf(saved), items: [] }); // a plan can be left without exercises
    await deletePlan(db, plan.id);
    await expect(savePlan(db, plan.id, draftOf(saved))).rejects.toThrow(/Nie ma takiego planu/);
  });

  it('during its workout everything but the order', async () => {
    const [a, b, c] = [await exercise('A'), await exercise('B'), await exercise('C')];
    const plan = await createPlan(db, 'Góra', [0], [item(a), item(b)]);
    const session = await startSession(db, plan, 0);
    await expect(savePlan(db, plan.id, { ...draftOf(plan), items: [item(b), item(a)] })).rejects.toThrow(/podczas treningu/);
    await savePlan(db, plan.id, { name: 'Góra', weekdays: [1], items: [item(b, 4), item(c)] });
    expect((await db.sessions.get(session.id))!.exercises.map((e) => e.exerciseId)).toEqual([a, b]);
    await finishWorkout(db, session.id, 100);
    await savePlan(db, plan.id, { name: 'Góra', weekdays: [1], items: [item(c), item(b)] });
  });
});
