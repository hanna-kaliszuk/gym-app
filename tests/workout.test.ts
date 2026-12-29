import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GymDB } from '../src/core/db/db';
import { getActiveSession, proposeTarget, startSession } from '../src/core/db/repo';
import {
  addRest,
  changeSets,
  chooseLoad,
  deleteWorkout,
  discardWorkout,
  endSet,
  endWarmup,
  finishWorkout,
  goToExercise,
  pauseWorkout,
  resumeWorkout,
  saveSet,
  skipExercise,
  startSet,
  updateSet,
} from '../src/core/db/workout';
import type { Session } from '../src/core/db/types';
import { activeMs, isPaused, pausedMs } from '../src/core/domain/pauses';
import { nextQueuedPlan } from '../src/core/domain/queue';
import { measuredValue, workoutView } from '../src/core/domain/workoutView';
import { applyImport } from '../src/core/import/applyImport';
import { parsePlanMarkdown } from '../src/core/import/planMarkdown';

const fixture = readFileSync(fileURLToPath(new URL('./fixtures/example-plan.md', import.meta.url)), 'utf8');

// Plan "Góra": Lat pulldown 3×8-12 rest 90 s · Assisted dip 3×6-10 rest 120 s · Push-up 2×10-20 rest 60 s
let db: GymDB;
let name: string;
let n = 0;
const T0 = Date.UTC(2027, 0, 4, 17, 0, 0);
const at = (sec: number) => T0 + sec * 1000;

beforeEach(async () => {
  name = `workout-${n++}`;
  db = new GymDB(name);
  await db.open();
  await applyImport(db, parsePlanMarkdown(fixture));
});
afterEach(async () => {
  db.close();
  await db.delete();
});

const plan = async (p: string) => (await db.plans.toArray()).find((x) => x.name === p)!;
const session = async (id: string) => (await db.sessions.get(id))!;
const view = async (id: string, nowSec: number) =>
  workoutView(await session(id), await db.sets.where('sessionId').equals(id).toArray(), at(nowSec))!;

/** Runs one set: start at `s`, end after `dur`, save result. */
async function doSet(id: string, s: number, dur: number, load: number | null, value: number) {
  await startSet(db, id, at(s));
  await endSet(db, id, at(s + dur));
  await saveSet(db, id, { load, value });
}

describe('active workout (spec §7)', () => {
  it('one-sided exercises: every set is saved with its side, left first; others have none', async () => {
    const s = await startSession(db, await plan('Extra'), at(0));
    await endWarmup(db, s.id, at(10));
    await doSet(s.id, 20, 30, 20, 30);
    await doSet(s.id, 60, 30, 20, 30);
    await startSet(db, s.id, at(100), { extra: true });
    await endSet(db, s.id, at(130));
    await saveSet(db, s.id, { load: 20, value: 30 });
    const saved = (await db.sets.where('sessionId').equals(s.id).toArray()).sort((a, b) => a.idx - b.idx);
    expect(saved.map((x) => x.side)).toEqual(['L', 'P', 'L']);
    await discardWorkout(db, s.id);

    const g = await startSession(db, await plan('Góra'), at(200));
    await doSet(g.id, 210, 30, 40, 8);
    expect(await db.sets.where('sessionId').equals(g.id).first()).not.toHaveProperty('side');
  });

  it('the load chosen during the rest is saved at once and lasts until its set is saved', async () => {
    const s = await startSession(db, await plan('Góra'), at(0));
    const chosen = async () => (await view(s.id, 1)).chosen;
    await chooseLoad(db, s.id, 40); // warm-up: there is no field yet
    expect(await chosen()).toBeNull();
    await endWarmup(db, s.id, at(10));
    await chooseLoad(db, s.id, 40);
    await chooseLoad(db, s.id, 42.5);
    expect(await chosen()).toEqual({ exIdx: 0, load: 42.5 });
    await startSet(db, s.id, at(20));
    await chooseLoad(db, s.id, 99); // too late for this set
    await endSet(db, s.id, at(50));
    await addRest(db, s.id);
    expect(await chosen()).toEqual({ exIdx: 0, load: 42.5 });
    await saveSet(db, s.id, { load: 42.5, value: 8 });
    expect(await chosen()).toBeNull();
    await chooseLoad(db, s.id, null); // field cleared
    expect(await chosen()).toEqual({ exIdx: 0, load: null });

    // After the last planned set it is for the next exercise, and an extra set does not lose it
    await doSet(s.id, 100, 30, 42.5, 8);
    await doSet(s.id, 200, 30, 42.5, 8);
    await chooseLoad(db, s.id, 30);
    await startSet(db, s.id, at(300), { extra: true });
    await endSet(db, s.id, at(330));
    await saveSet(db, s.id, { load: 42.5, value: 8 });
    expect(await chosen()).toEqual({ exIdx: 1, load: 30 });
    await startSet(db, s.id, at(400));
    expect((await view(s.id, 401)).exIdx).toBe(1);
    expect(await chosen()).toEqual({ exIdx: 1, load: 30 });
    await endSet(db, s.id, at(430));
    await saveSet(db, s.id, { load: 30, value: 8 });

    // A skipped exercise takes its load with it
    await chooseLoad(db, s.id, 35);
    await skipExercise(db, s.id);
    expect(await chosen()).toBeNull();
  });

  it('a timed set: its clock gives the result; reps are never measured', () => {
    expect(measuredValue({ type: 'time' }, 47)).toBe(47);
    expect(measuredValue({ type: 'time' }, null)).toBeNull();
    for (const type of ['weight', 'assisted', 'bodyweight'] as const) expect(measuredValue({ type }, 47)).toBeNull();
  });

  it('warm-up → sets with rest → next exercise → summary, all times recorded', async () => {
    const s = await startSession(db, await plan('Góra'), at(0));
    expect((await view(s.id, 30)).phase).toBe('warmup');
    expect((await view(s.id, 30)).phaseElapsedSec).toBe(30);

    await endWarmup(db, s.id, at(300));
    let v = await view(s.id, 310);
    expect(v.phase).toBe('ready');
    expect(v.setNumber).toBe(1);
    expect(v.exercise.target).toEqual({ load: null, value: 8 });

    await startSet(db, s.id, at(320));
    v = await view(s.id, 345);
    expect(v.phase).toBe('set');
    expect(v.phaseElapsedSec).toBe(25);

    await endSet(db, s.id, at(360));
    v = await view(s.id, 370);
    expect(v.phase).toBe('entry');
    expect(v.restLeftSec).toBe(80); // rest already counts from the end of the set

    await saveSet(db, s.id, { load: 40, value: 9 });
    v = await view(s.id, 380);
    expect(v.phase).toBe('rest');
    expect(v.restLeftSec).toBe(70);
    expect(v.setNumber).toBe(2);

    await doSet(s.id, 460, 40, 40, 9); // rest 100 s (10 s overtime)
    await doSet(s.id, 600, 40, 40, 8);
    v = await view(s.id, 650);
    expect(v.plannedDone).toBe(true);
    expect(v.restLeftSec).toBe(120 - 10); // between exercises: next exercise's rest
    expect(v.nextSetExIdx).toBe(1);

    await startSet(db, s.id, at(760)); // moves on to Assisted dip
    v = await view(s.id, 761);
    expect(v.exercise.exerciseId).toBe(s.exercises[1]!.exerciseId);
    expect(v.setNumber).toBe(1);
    await endSet(db, s.id, at(790));
    await saveSet(db, s.id, { load: 30, value: 6 });

    await finishWorkout(db, s.id, at(900));
    const done = await session(s.id);
    expect(done.status).toBe('done');
    expect(done.live).toBeUndefined();
    expect(done.endedEarly).toBe(true);
    expect(done.warmupEndedAt! - done.warmupStartedAt!).toBe(300_000);
    expect(done.endedAt! - done.startedAt).toBe(900_000);
    expect(done.exercises[0]).toMatchObject({ startedAt: at(320), endedAt: at(640) });
    expect(done.exercises[2]!.skipped).toBe(true);

    const sets = (await db.sets.where('sessionId').equals(s.id).toArray()).sort((a, b) => a.endedAt - b.endedAt);
    expect(sets.map((x) => [x.endedAt - x.startedAt, x.restBeforeSec])).toEqual([
      [40_000, null],
      [40_000, 100],
      [40_000, 100],
      [30_000, 120],
    ]);
  });

  it('+10 s can be tapped repeatedly, only for the current rest; overtime goes negative', async () => {
    const s = await startSession(db, await plan('Góra'), at(0));
    await endWarmup(db, s.id, at(60));
    await doSet(s.id, 60, 30, 40, 9);
    await addRest(db, s.id);
    await addRest(db, s.id);
    expect((await view(s.id, 90)).restLeftSec).toBe(110);
    expect((await view(s.id, 220)).restLeftSec).toBe(-20);

    await doSet(s.id, 220, 30, 40, 9);
    expect((await view(s.id, 250)).restLeftSec).toBe(90); // back to the plan's rest
  });

  it('"Pomiń przerwę" = start the next set at any moment; rest saved = real time', async () => {
    const s = await startSession(db, await plan('Góra'), at(0));
    await endWarmup(db, s.id, at(60));
    await doSet(s.id, 60, 30, 40, 9);
    await startSet(db, s.id, at(105)); // skip after 15 s of a 90 s rest
    await endSet(db, s.id, at(130));
    await saveSet(db, s.id, { load: 40, value: 9 });
    const sets = (await db.sets.where('sessionId').equals(s.id).sortBy('endedAt'));
    expect(sets[1]!.restBeforeSec).toBe(15);
  });

  it('extra sets beyond the plan; they do not change progression (decision 4A)', async () => {
    const s = await startSession(db, await plan('Góra'), at(0));
    await endWarmup(db, s.id, at(0));
    for (let i = 0; i < 3; i++) await doSet(s.id, 100 * i, 30, 40, 12);
    expect((await view(s.id, 300)).plannedDone).toBe(true);

    await startSet(db, s.id, at(400), { extra: true });
    let v = await view(s.id, 401);
    expect(v.exIdx).toBe(0);
    expect(v.setNumber).toBe(4);
    await endSet(db, s.id, at(430));
    await saveSet(db, s.id, { load: 40, value: 7 });
    v = await view(s.id, 431);
    expect(v.setsDone).toHaveLength(4);

    await finishWorkout(db, s.id, at(500));
    const ex = (await db.exercises.toArray()).find((e) => e.name === 'Lat pulldown')!;
    expect(await proposeTarget(db, ex)).toMatchObject({ load: 42.5, value: 8 });
  });

  it('skipping an exercise', async () => {
    const s = await startSession(db, await plan('Góra'), at(0));
    await endWarmup(db, s.id, at(10));
    await skipExercise(db, s.id);
    let v = await view(s.id, 20);
    expect(v.exIdx).toBe(1);
    expect(v.phase).toBe('ready');
    expect((await session(s.id)).exercises[0]!.skipped).toBe(true);

    // Skipping during a rest keeps the break running, with the next exercise's rest.
    await doSet(s.id, 20, 30, 30, 6);
    await skipExercise(db, s.id);
    v = await view(s.id, 60);
    expect(v.exIdx).toBe(2);
    expect(v.phase).toBe('rest');
    expect(v.restLeftSec).toBe(60 - 10);
    expect((await session(s.id)).exercises[1]!.skipped).toBe(true); // not proposed again

    // Not possible during a set, and not on the last exercise.
    await startSet(db, s.id, at(70));
    await skipExercise(db, s.id);
    expect((await view(s.id, 71)).exIdx).toBe(2);
    await finishWorkout(db, s.id, at(80));
    const done = await session(s.id);
    expect(done.exercises.map((e) => !!e.skipped)).toEqual([true, false, true]); // the middle one has a set
  });

  it('skipping the coming exercise: the one after it is proposed; skipping all of them leaves nothing', async () => {
    const s = await startSession(db, await plan('Góra'), at(0));
    for (let i = 0; i < 3; i++) await doSet(s.id, 100 * i, 30, 40, 9);
    await chooseLoad(db, s.id, 25); // for the coming one: goes away with it
    await skipExercise(db, s.id);
    let v = await view(s.id, 240);
    expect(v).toMatchObject({ exIdx: 0, nextSetExIdx: 2, chosen: null, restLeftSec: 60 - 10 });
    await skipExercise(db, s.id);
    v = await view(s.id, 240);
    expect(v).toMatchObject({ exIdx: 0, nextSetExIdx: null, restLeftSec: null });
    // A skipped one can still be chosen
    await goToExercise(db, s.id, 1);
    v = await view(s.id, 240);
    expect(v).toMatchObject({ exIdx: 1, nextSetExIdx: 1, restLeftSec: 120 - 10 });
    expect((await session(s.id)).exercises[1]).not.toHaveProperty('skipped');
  });

  it('another exercise in between: the one left keeps its sets and comes back first', async () => {
    const s = await startSession(db, await plan('Góra'), at(0));
    await endWarmup(db, s.id, at(10));
    await doSet(s.id, 20, 30, 40, 9); // Lat pulldown 1/3, then the machine is taken
    await goToExercise(db, s.id, 2);
    let v = await view(s.id, 60);
    expect(v).toMatchObject({ exIdx: 2, phase: 'rest', restLeftSec: 60 - 10, setNumber: 1, nextExIdx: 0 });
    expect(v.afterNextExercise?.exerciseId).toBe(s.exercises[1]!.exerciseId);

    await startSet(db, s.id, at(100));
    await goToExercise(db, s.id, 1); // not during a set
    expect((await view(s.id, 101)).exIdx).toBe(2);
    await endSet(db, s.id, at(130));
    await saveSet(db, s.id, { load: 0, value: 12 });
    await startSet(db, s.id, at(200));
    await endSet(db, s.id, at(230));
    expect((await view(s.id, 230)).restLeftSec).toBe(90); // already the rest of the one left
    await saveSet(db, s.id, { load: 0, value: 12 });
    expect((await view(s.id, 231)).nextSetExIdx).toBe(0);

    await startSet(db, s.id, at(300));
    v = await view(s.id, 301);
    expect(v).toMatchObject({ exIdx: 0, setNumber: 2, nextExIdx: 1 });
    await endSet(db, s.id, at(330));
    await saveSet(db, s.id, { load: 40, value: 8 });
    await doSet(s.id, 400, 30, 40, 8);
    expect((await view(s.id, 440)).nextSetExIdx).toBe(1);
    for (let i = 0; i < 3; i++) await doSet(s.id, 500 + 100 * i, 30, 30, 6);
    expect((await view(s.id, 740)).nextSetExIdx).toBeNull();
    await finishWorkout(db, s.id, at(800));
    expect((await session(s.id)).endedEarly).toBe(false);
  });

  it('going to an exercise already done: the coming set is an extra one', async () => {
    const s = await startSession(db, await plan('Góra'), at(0));
    for (let i = 0; i < 3; i++) await doSet(s.id, 100 * i, 30, 40, 9);
    await goToExercise(db, s.id, 0);
    expect(await view(s.id, 240)).toMatchObject({ exIdx: 0, nextSetExIdx: 0, setNumber: 4 });
    await chooseLoad(db, s.id, 35);
    await startSet(db, s.id, at(300));
    expect((await session(s.id)).live).toMatchObject({ exIdx: 0, phase: 'set', extra: true, chosen: { exIdx: 0, load: 35 } });
    await endSet(db, s.id, at(330));
    await saveSet(db, s.id, { load: 35, value: 9 });
    expect(await view(s.id, 340)).toMatchObject({ nextSetExIdx: 1, chosen: null }); // back to the plan
    // Changed one's mind without doing it: another exercise can be chosen
    await goToExercise(db, s.id, 0);
    await goToExercise(db, s.id, 1);
    expect(await view(s.id, 340)).toMatchObject({ exIdx: 1, nextSetExIdx: 1, setNumber: 1 });
  });

  it('going to an exercise during the warm-up keeps the warm-up; not possible while paused', async () => {
    const s = await startSession(db, await plan('Góra'), at(0));
    await goToExercise(db, s.id, 1);
    await goToExercise(db, s.id, 99); // no such exercise
    expect(await view(s.id, 30)).toMatchObject({ phase: 'warmup', phaseElapsedSec: 30, exIdx: 1 });
    await endWarmup(db, s.id, at(40));
    expect(await view(s.id, 50)).toMatchObject({ phase: 'ready', exIdx: 1, nextExIdx: 0 });
    await pauseWorkout(db, s.id, at(60));
    await expect(goToExercise(db, s.id, 2)).rejects.toThrow(/wstrzymany/);
  });

  it('nothing to start after the last planned set → finish (or an extra set)', async () => {
    const s = await startSession(db, await plan('Extra'), at(0)); // 1 exercise, 2 sets
    await doSet(s.id, 10, 30, 0, 25); // starting from warm-up ends the warm-up
    expect((await session(s.id)).warmupEndedAt).toBe(at(10));
    await doSet(s.id, 100, 30, 0, 25);
    const v = await view(s.id, 140);
    expect(v.nextSetExIdx).toBeNull();
    expect(v.restLeftSec).toBeNull();
    await startSet(db, s.id, at(150));
    expect((await view(s.id, 151)).phase).toBe('rest');
  });

  it('correcting a saved set', async () => {
    const s = await startSession(db, await plan('Góra'), at(0));
    await doSet(s.id, 10, 30, 40, 9);
    const [set] = await db.sets.where('sessionId').equals(s.id).toArray();
    await updateSet(db, set!.id, { load: 42.5, value: 8 });
    expect(await db.sets.get(set!.id)).toMatchObject({ load: 42.5, value: 8 });
  });

  it('sets corrected and added to a finished workout, also to an exercise that was left out', async () => {
    const s = await startSession(db, await plan('Góra'), at(0));
    await doSet(s.id, 10, 30, 40, 9);
    await expect(changeSets(db, s.id, s.exercises[0]!.exerciseId, { corrected: [], added: [{ load: 40, value: 8 }] })).rejects.toThrow(); // still running
    await finishWorkout(db, s.id, at(100));
    const [lat, dip] = s.exercises.map((e) => e.exerciseId) as [string, string];
    const of = async (id: string) => (await db.sets.where('sessionId').equals(s.id).toArray()).filter((x) => x.exerciseId === id).sort((a, b) => a.idx - b.idx);
    const [first] = await of(lat);

    await changeSets(db, s.id, lat, { corrected: [{ setId: first!.id, result: { load: 42.5, value: 7 } }], added: [{ load: 45, value: 6 }, { load: 45, value: 5 }] });
    expect(await of(lat)).toMatchObject([{ load: 42.5, value: 7 }, { idx: 1, load: 45, value: 6, addedLater: true, restBeforeSec: null }, { idx: 2, value: 5 }]);
    expect((await of(lat)).map((x) => x.endedAt)).toEqual([at(40), at(40) + 1, at(40) + 2]);

    expect((await session(s.id)).exercises[1]).toMatchObject({ skipped: true });
    await changeSets(db, s.id, dip, { corrected: [], added: [{ load: 20, value: 8 }] });
    expect((await session(s.id)).exercises[1]!.skipped).toBeUndefined();
    expect((await session(s.id)).exercises[2]).toMatchObject({ skipped: true });

    // A wrong set: nothing is saved, neither the added one
    await expect(changeSets(db, s.id, dip, { corrected: [{ setId: first!.id, result: { load: 1, value: 1 } }], added: [{ load: 1, value: 1 }] })).rejects.toThrow('Nie ma takiej serii');
    expect(await of(dip)).toHaveLength(1);
  });

  it('sets taken off a finished workout: the time follows, and without any set the exercise is left out', async () => {
    const s = await startSession(db, await plan('Góra'), at(0));
    await doSet(s.id, 10, 30, 40, 9);
    await doSet(s.id, 100, 30, 40, 8);
    await doSet(s.id, 200, 30, 40, 7);
    const own = async () => (await db.sets.where('sessionId').equals(s.id).toArray()).sort((a, b) => a.idx - b.idx);
    const [first, second, third] = (await own()).map((x) => x.id) as [string, string, string];
    const lat = s.exercises[0]!.exerciseId;
    await finishWorkout(db, s.id, at(300));

    // All in one go; the new one comes after the last that stays
    await changeSets(db, s.id, lat, { removed: [first, third], corrected: [{ setId: second, result: { load: 42.5, value: 8 } }], added: [{ load: 45, value: 6 }] });
    expect((await own()).map((x) => [x.idx, x.load, x.value])).toEqual([[1, 42.5, 8], [2, 45, 6]]);
    expect((await session(s.id)).exercises[0]).toMatchObject({ startedAt: at(100), endedAt: at(130) });

    await changeSets(db, s.id, lat, { removed: (await own()).map((x) => x.id) });
    const left = (await session(s.id)).exercises[0]!;
    expect([left.skipped, left.startedAt, left.endedAt]).toEqual([true, undefined, undefined]);
    await expect(changeSets(db, s.id, lat, { removed: [first] })).rejects.toThrow('Nie ma takiej serii');

    // It can be done again
    await changeSets(db, s.id, lat, { added: [{ load: 45, value: 6 }] });
    expect((await own()).map((x) => [x.idx, x.load])).toEqual([[0, 45]]);
    expect((await session(s.id)).exercises[0]!.skipped).toBeUndefined();
  });

  it('an exercise from outside the plan put into a finished workout, and taken out again', async () => {
    const s = await startSession(db, await plan('Góra'), at(0));
    await doSet(s.id, 10, 30, 40, 9);
    await finishWorkout(db, s.id, at(100));
    const other = (await db.exercises.toArray()).find((e) => !s.exercises.some((x) => x.exerciseId === e.id))!;
    await changeSets(db, s.id, other.id, { added: [{ load: 20, value: 8 }, { load: 20, value: 7 }] });
    const after = await session(s.id);
    expect(after.exercises).toHaveLength(s.exercises.length + 1);
    expect(after.exercises.at(-1)).toMatchObject({ exerciseId: other.id, plannedSets: 2, addedLater: true });
    // The next target comes from it as from any other workout
    expect((await proposeTarget(db, other)).firstTime).toBe(false);

    const ids = (await db.sets.toArray()).filter((x) => x.exerciseId === other.id).map((x) => x.id);
    await changeSets(db, s.id, other.id, { removed: ids });
    expect((await session(s.id)).exercises.map((e) => e.exerciseId)).toEqual(s.exercises.map((e) => e.exerciseId));
  });

  it('finishing early discards a running set and marks the workout', async () => {
    const s = await startSession(db, await plan('Góra'), at(0));
    await doSet(s.id, 10, 30, 40, 9);
    await startSet(db, s.id, at(200));
    await finishWorkout(db, s.id, at(220));
    expect(await db.sets.where('sessionId').equals(s.id).count()).toBe(1);
    expect((await session(s.id)).endedEarly).toBe(true);
  });

  it('discarding a workout removes it and its sets', async () => {
    const s = await startSession(db, await plan('Góra'), at(0));
    await doSet(s.id, 10, 30, 40, 9);
    await discardWorkout(db, s.id);
    expect(await db.sessions.count()).toBe(0);
    expect(await db.sets.count()).toBe(0);
  });

  it('closing the app mid-set loses neither sets nor time (§13)', async () => {
    const s = await startSession(db, await plan('Góra'), at(0));
    await endWarmup(db, s.id, at(120));
    await doSet(s.id, 130, 30, 40, 9);
    await startSet(db, s.id, at(250));

    // "Close" the app: drop the connection, then open a fresh one, like a relaunch.
    db.close();
    db = new GymDB(name);
    await db.open();

    const active = (await getActiveSession(db)) as Session;
    expect(active.id).toBe(s.id);
    // 10 minutes later (screen locked / app closed): timers are computed from timestamps.
    const v = workoutView(active, await db.sets.where('sessionId').equals(s.id).toArray(), at(850));
    expect(v!.phase).toBe('set');
    expect(v!.phaseElapsedSec).toBe(600);
    expect(v!.totalElapsedSec).toBe(850);
    expect(v!.setsDone).toHaveLength(1);
    expect(v!.setNumber).toBe(2);

    await endSet(db, s.id, at(870));
    await saveSet(db, s.id, { load: 40, value: 9 });
    const sets = await db.sets.where('sessionId').equals(s.id).sortBy('endedAt');
    expect(sets[1]).toMatchObject({ startedAt: at(250), endedAt: at(870) });
  });

  it('actions are ignored in the wrong phase (double taps are harmless)', async () => {
    const s = await startSession(db, await plan('Góra'), at(0));
    await endWarmup(db, s.id, at(10));
    await startSet(db, s.id, at(20));
    await startSet(db, s.id, at(25)); // double tap
    await endSet(db, s.id, at(50));
    await endSet(db, s.id, at(55)); // double tap
    await saveSet(db, s.id, { load: 40, value: 9 });
    await saveSet(db, s.id, { load: 40, value: 9 }); // double tap
    const sets = await db.sets.where('sessionId').equals(s.id).toArray();
    expect(sets).toHaveLength(1);
    expect(sets[0]).toMatchObject({ startedAt: at(20), endedAt: at(50) });
  });
});

describe('deleting a finished workout (e.g. finished by mistake)', () => {
  const queued = async () => nextQueuedPlan(await db.plans.toArray(), await db.sessions.toArray())?.name;

  it('removes the workout and its sets; queue, next target and counts go back', async () => {
    const lat = (await db.exercises.toArray()).find((e) => e.name === 'Lat pulldown')!;
    // Workout 1 (kept): Góra, Lat pulldown 40 × 8 → next target 40 × 9
    const s1 = await startSession(db, await plan('Góra'), at(0));
    await endWarmup(db, s1.id, at(10));
    await doSet(s1.id, 20, 30, 40, 8);
    await finishWorkout(db, s1.id, at(100));
    expect(await queued()).toBe('Dół');
    const before = await proposeTarget(db, lat);

    // Workout 2 (the mistake): Dół — moves the queue; and Lat pulldown 45 × 12 changes the target
    const s2 = await startSession(db, await plan('Dół'), at(1000));
    await endWarmup(db, s2.id, at(1010));
    await doSet(s2.id, 1020, 30, 20, 10); // Goblet squat
    await finishWorkout(db, s2.id, at(1100));
    const s3 = await startSession(db, await plan('Góra'), at(2000));
    await endWarmup(db, s3.id, at(2010));
    await doSet(s3.id, 2020, 30, 45, 12);
    await finishWorkout(db, s3.id, at(2100));
    expect(await proposeTarget(db, lat)).not.toEqual(before);

    await deleteWorkout(db, s3.id);
    await deleteWorkout(db, s2.id);
    expect(await db.sessions.count()).toBe(1);
    expect(await db.sets.where('sessionId').anyOf([s2.id, s3.id]).count()).toBe(0);
    expect(await db.sets.where('sessionId').equals(s1.id).count()).toBe(1); // others untouched
    expect(await queued()).toBe('Dół');
    expect(await proposeTarget(db, lat)).toEqual(before);
  });

  it('refuses an unfinished workout (that one is discarded instead); unknown id is a no-op', async () => {
    const s = await startSession(db, await plan('Góra'), at(0));
    await expect(deleteWorkout(db, s.id)).rejects.toThrow(/odrzucić/);
    expect(await getActiveSession(db)).toBeDefined();
    await deleteWorkout(db, 'nope');
  });
});

describe('pause', () => {
  it('pausedMs / activeMs: overlap with the range; an open pause lasts until "to"', () => {
    const p = [{ from: 100, to: 200 }, { from: 500 }];
    expect(pausedMs(p, 0, 1000)).toBe(100 + 500);
    expect(pausedMs(p, 150, 600)).toBe(50 + 100);
    expect(pausedMs(p, 300, 400)).toBe(0);
    expect(activeMs(p, 0, 1000)).toBe(400);
    expect(activeMs(undefined, 0, 1000)).toBe(1000);
    expect(isPaused({ pauses: p })).toBe(true);
    expect(isPaused({ pauses: [{ from: 1, to: 2 }] })).toBe(false);
    expect(isPaused({})).toBe(false);
  });

  it('stops every clock: warm-up, set, rest countdown, total — and recorded times exclude it', async () => {
    const s = await startSession(db, await plan('Góra'), at(0));
    await pauseWorkout(db, s.id, at(60)); // during warm-up
    let v = await view(s.id, 600);
    expect(v.paused).toBe(true);
    expect(v.phaseElapsedSec).toBe(60); // frozen
    expect(v.totalElapsedSec).toBe(60);
    await resumeWorkout(db, s.id, at(600));
    expect((await view(s.id, 630)).phaseElapsedSec).toBe(90);

    await endWarmup(db, s.id, at(660)); // warm-up = 120 s active
    await startSet(db, s.id, at(670));
    await pauseWorkout(db, s.id, at(690)); // 20 s into the set
    expect((await view(s.id, 900)).phaseElapsedSec).toBe(20);
    await resumeWorkout(db, s.id, at(900));
    await endSet(db, s.id, at(910)); // set = 30 s active
    expect((await view(s.id, 930)).setSec).toBe(30); // the rest does not change it
    await saveSet(db, s.id, { load: 40, value: 8 });

    // Rest countdown 90 s: 30 s pass, pause 5 min, the countdown still shows 60 s
    await pauseWorkout(db, s.id, at(940));
    v = await view(s.id, 1240);
    expect(v.restLeftSec).toBe(60);
    await resumeWorkout(db, s.id, at(1240));
    expect((await view(s.id, 1250)).restLeftSec).toBe(50);
    await startSet(db, s.id, at(1260)); // rest = 50 s active (not 350)
    await endSet(db, s.id, at(1290));
    await saveSet(db, s.id, { load: 40, value: 8 });
    const sets = (await db.sets.where('sessionId').equals(s.id).toArray()).sort((a, b) => a.idx - b.idx);
    expect(sets[1]!.restBeforeSec).toBe(50);
    expect(Math.round(activeMs((await session(s.id)).pauses, sets[0]!.startedAt, sets[0]!.endedAt) / 1000)).toBe(30);
    expect((await view(s.id, 1300)).totalElapsedSec).toBe(1300 - 540 - 210 - 300);
  });

  it('while paused nothing else happens; pause/resume twice is harmless; survives a reload', async () => {
    const s = await startSession(db, await plan('Góra'), at(0));
    await pauseWorkout(db, s.id, at(10));
    await pauseWorkout(db, s.id, at(20)); // already paused: no second pause
    expect((await session(s.id)).pauses).toEqual([{ from: at(10) }]);
    await expect(endWarmup(db, s.id, at(30))).rejects.toThrow(/wstrzymany/);
    await expect(startSet(db, s.id, at(30))).rejects.toThrow(/wstrzymany/);
    // "Reload": a new database connection sees the same pause
    const again = new GymDB(name);
    await again.open();
    expect(isPaused((await again.sessions.get(s.id))!)).toBe(true);
    again.close();
    await resumeWorkout(db, s.id, at(40));
    await resumeWorkout(db, s.id, at(50)); // not paused: no-op
    expect((await session(s.id)).pauses).toEqual([{ from: at(10), to: at(40) }]);
  });

  it('finishing while paused closes the pause; total time excludes it', async () => {
    const s = await startSession(db, await plan('Góra'), at(0));
    await endWarmup(db, s.id, at(60));
    await pauseWorkout(db, s.id, at(100));
    await finishWorkout(db, s.id, at(400));
    const done = await session(s.id);
    expect(done.status).toBe('done');
    expect(done.pauses).toEqual([{ from: at(100), to: at(400) }]);
    expect(activeMs(done.pauses, done.startedAt, done.endedAt!)).toBe(100_000);
  });
});
