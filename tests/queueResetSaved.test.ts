import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Plan, Session, Weekday } from '../src/core';
import { queueState } from '../src/core/api/queue';
import { buildTrainingHome } from '../src/core/api/training';
import { createBackup, parseBackup, restoreBackup } from '../src/core/backup/backup';
import { GymDB } from '../src/core/db/db';
import { savePastWorkout } from '../src/core/db/pastWorkout';
import { activePlans, archivePlan, deletePlan, restorePlan } from '../src/core/db/plans';
import { resetQueue, savedQueueReset } from '../src/core/db/queueReset';
import { startSession } from '../src/core/db/repo';
import { resetAll } from '../src/core/db/reset';

// Week of Mon 2027-01-04 … Sun 2027-01-10 (local time); A on Tuesday, B on Thursday, C on Sunday.
const TUE = 5, WED = 6, THU = 7;
const day = (d: number, h = 18) => new Date(2027, 0, d, h);
const plan = (id: string, weekdays: Weekday[]): Plan => ({ id, name: `Plan ${id}`, weekdays, items: [{ exerciseId: 'e', sets: 1, restSec: 90 }], createdAt: 0 });

let db: GymDB;
let n = 0;
beforeEach(async () => {
  db = new GymDB(`queue-reset-${n++}`);
  await db.exercises.add({ id: 'e', name: 'E', type: 'weight', unilateral: false, lower: 8, upper: 12, increment: 2.5, archived: false, createdAt: 0 });
  await db.plans.bulkAdd([plan('A', [1]), plan('B', [3]), plan('C', [6])]);
});
afterEach(() => db.delete());

const state = async (now: Date, from = db) => queueState(await activePlans(from), await from.sessions.toArray(), await savedQueueReset(from), now);
const next = async () => (await state(day(WED))).next?.planName;
const planOf = async (id: string) => (await db.plans.get(id))!;
/** Started and finished the way the app does it. */
async function work(id: string, at: Date): Promise<Session> {
  const s = await startSession(db, await planOf(id), at.getTime());
  await db.sessions.update(s.id, { status: 'done', endedAt: at.getTime() + 3_600_000 });
  return s;
}
const past = (planId: string, date: string, now: Date) => savePastWorkout(db, { planId, date, minutes: null, results: { e: [{ load: 50, value: 9 }] } }, now.getTime());

describe('what the question says', () => {
  it('next now and after a reset', async () => {
    expect(await state(day(WED))).toEqual({
      next: { planName: 'Plan A', weekday: 1 },
      afterReset: { planName: 'Plan B', weekday: 3, daysAway: 1 },
      agrees: false,
      inWorkout: null,
    });
    await resetQueue(db, day(WED));
    expect(await state(day(WED))).toMatchObject({ next: { planName: 'Plan B' }, agrees: true });
    expect(await state(day(THU))).toMatchObject({ afterReset: { daysAway: 0 }, agrees: true });
  });

  it('the same plan on two days is still a change', async () => {
    await db.plans.clear();
    await db.plans.bulkAdd([plan('P', [1, 3]), plan('C', [6])]);
    expect(await state(day(WED))).toMatchObject({ next: { planName: 'Plan P', weekday: 1 }, afterReset: { planName: 'Plan P', weekday: 3 }, agrees: false });
  });

  it('no training days; a workout being done', async () => {
    await startSession(db, await planOf('A'), day(TUE).getTime());
    expect((await state(day(TUE))).inWorkout).toBe('Plan A');
    await db.plans.clear();
    expect(await state(day(WED))).toMatchObject({ next: null, afterReset: null });
  });
});

describe('a reset', () => {
  it('leaves plans, workouts and sets as they were', async () => {
    await work('A', day(TUE));
    const all = async () => JSON.stringify([await db.plans.toArray(), await db.sessions.toArray(), await db.sets.toArray()]);
    const before = await all();
    await resetQueue(db, day(WED));
    expect(await all()).toBe(before);
  });

  it('is refused during a workout and without training days, and saves nothing', async () => {
    const s = await startSession(db, await planOf('A'), day(TUE).getTime());
    await expect(resetQueue(db, day(TUE, 19))).rejects.toThrow('Najpierw zakończ trening');
    await db.sessions.delete(s.id);
    await db.plans.clear();
    await expect(resetQueue(db, day(WED))).rejects.toThrow('Żaden plan nie ma dnia');
    expect(await savedQueueReset(db)).toBeNull();
  });

  it('the next workout is in the queue and moves it', async () => {
    await resetQueue(db, day(WED));
    expect((await startSession(db, await planOf('B'), day(THU).getTime()))).toMatchObject({ inQueue: true, queueWeekday: 3 });
    await db.sessions.toCollection().modify({ status: 'done' });
    expect(await next()).toBe('Plan C');
  });

  it('a workout started out of the queue does not', async () => {
    await resetQueue(db, day(WED));
    expect((await work('A', day(THU))).inQueue).toBe(false);
    expect(await next()).toBe('Plan B');
  });

  it('a workout added to a day before it: judged by the old queue, and it moves nothing', async () => {
    await resetQueue(db, day(WED));
    expect((await past('A', '2027-01-05', day(WED))).inQueue).toBe(true);
    expect(await next()).toBe('Plan B');
  });

  it("the day's own workout added after it moves the queue", async () => {
    await resetQueue(db, day(THU, 18));
    expect((await past('B', '2027-01-07', day(THU, 20))).inQueue).toBe(true);
    expect(await next()).toBe('Plan C');
  });

  it('the plan is archived, brought back and deleted', async () => {
    await resetQueue(db, day(WED));
    await archivePlan(db, 'B');
    expect(await next()).toBe('Plan C');
    await restorePlan(db, 'B');
    expect(await next()).toBe('Plan B');
    await deletePlan(db, 'B');
    expect(await next()).toBe('Plan C');
  });

  it('„Dziś” and the window for starting a workout show the same plan', async () => {
    await resetQueue(db, day(WED));
    const home = buildTrainingHome(
      { plans: await activePlans(db), sessions: [], activities: [], checks: [], exercises: [], sets: [], lastExport: null, oldest: null, queueReset: await savedQueueReset(db) },
      day(WED),
    );
    expect(home.next).toMatchObject({ daysAway: 1, planName: 'Plan B' });
    expect(home.defaultPlan?.id).toBe('B');
    expect(home.startPlans.map((p) => [p.plan.id, p.inQueue])).toEqual([['B', true], ['C', false], ['A', false]]);
  });
});

describe('with all the data', () => {
  const copy = async () => parseBackup(await createBackup(db, day(WED).getTime()), db.verno);

  it('comes back from a backup; an older backup without it works as before', async () => {
    const old = await copy();
    await resetQueue(db, day(WED));
    const fresh = await copy();
    await restoreBackup(db, old);
    expect(await savedQueueReset(db)).toBeNull();
    expect(await next()).toBe('Plan A');
    await restoreBackup(db, fresh);
    expect(await next()).toBe('Plan B');
  });

  it('„Wyzeruj dane” deletes it', async () => {
    await resetQueue(db, day(WED));
    await resetAll(db);
    expect(await savedQueueReset(db)).toBeNull();
  });
});
