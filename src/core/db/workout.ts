import { newId, type GymDB } from './db';
import { DEFAULT_REST_SEC } from '../domain/planDraft';
import { logSet } from './repo';
import type { Exercise, LiveState, Session, SessionExercise, SetLog } from './types';
import { isPaused } from '../domain/pauses';
import { exerciseStatus, nextToDo, restAfterSet, sideOfSet, workoutView } from '../domain/workoutView';

/*
 * Active-workout actions. Each one runs in a single transaction and saves the new live state
 * immediately, so closing the app at any point loses nothing (spec §7). All times come from
 * the `now` timestamp passed in — never from timers.
 */

async function load(
  db: GymDB,
  sessionId: string,
  { allowPaused = false } = {},
): Promise<{ session: Session; live: LiveState }> {
  const session = await db.sessions.get(sessionId);
  if (!session || session.status !== 'active' || !session.live) throw new Error('Brak aktywnego treningu');
  // While paused, only resume, finish and discard are possible (the screen offers nothing else).
  if (!allowPaused && isPaused(session)) throw new Error('Trening jest wstrzymany — najpierw wznów');
  return { session, live: session.live };
}

async function setsFor(db: GymDB, sessionId: string, exerciseId: string): Promise<SetLog[]> {
  return (await db.sets.where('sessionId').equals(sessionId).toArray())
    .filter((s) => s.exerciseId === exerciseId)
    .sort((a, b) => a.idx - b.idx);
}

function tx<T>(db: GymDB, fn: () => Promise<T>): Promise<T> {
  return db.transaction('rw', [db.sessions, db.sets, db.exercises], fn);
}

const allSets = (db: GymDB, sessionId: string) => db.sets.where('sessionId').equals(sessionId).toArray();

/** The load chosen during the rest, unless it was for exercise `used` (saved or skipped). */
const keepChosen = ({ chosen }: LiveState, used?: number): Pick<LiveState, 'chosen'> =>
  chosen && chosen.exIdx !== used ? { chosen } : {};

export function endWarmup(db: GymDB, sessionId: string, now: number) {
  return tx(db, async () => {
    const { live } = await load(db, sessionId);
    if (live.phase !== 'warmup') return;
    await db.sessions.update(sessionId, {
      warmupEndedAt: now,
      live: { exIdx: live.exIdx, phase: 'ready', since: now },
    });
  });
}

/**
 * "Start serii" (also "Pomiń przerwę"). When the current exercise's planned sets are done,
 * starts a set of the next exercise to do, unless `extra` is set (a set beyond the plan).
 */
export function startSet(db: GymDB, sessionId: string, now: number, opts: { extra?: boolean } = {}) {
  return tx(db, async () => {
    const { session, live } = await load(db, sessionId);
    if (live.phase === 'set' || live.phase === 'entry') return;
    let exIdx = live.exIdx;
    if (live.phase === 'warmup') {
      await db.sessions.update(sessionId, { warmupEndedAt: now });
    }
    const sets = await allSets(db, sessionId);
    let extra = false;
    if (exerciseStatus(session, sets, exIdx) === 'done') {
      const next = nextToDo(session, sets, exIdx);
      if (opts.extra || live.extra) extra = true;
      else if (next !== null) exIdx = next;
      else return; // nothing left: the screen offers "Zakończ trening"
    }
    await db.sessions.update(sessionId, {
      live: { exIdx, phase: 'set', since: now, setStartedAt: now, ...(extra ? { extra } : {}), ...keepChosen(live) },
    });
  });
}

/** Sets the load of the coming set, before it starts; null = not known (the field was cleared). */
export function chooseLoad(db: GymDB, sessionId: string, kg: number | null) {
  return tx(db, async () => {
    const { session, live } = await load(db, sessionId);
    if (live.phase !== 'ready' && live.phase !== 'rest') return;
    const sets = await allSets(db, sessionId);
    const exIdx = workoutView(session, sets, live.since)?.nextSetExIdx ?? null;
    if (exIdx === null) return;
    await db.sessions.update(sessionId, { live: { ...live, chosen: { exIdx, load: kg } } });
  });
}

/** "Koniec serii": the set ends now and the rest starts counting from here. */
export function endSet(db: GymDB, sessionId: string, now: number) {
  return tx(db, async () => {
    const { session, live } = await load(db, sessionId);
    if (live.phase !== 'set') return;
    const restSec = restAfterSet(session, await allSets(db, sessionId), live.exIdx);
    await db.sessions.update(sessionId, {
      live: {
        ...live,
        phase: 'entry',
        since: now,
        setStartedAt: live.setStartedAt ?? live.since,
        ...(restSec !== undefined ? { restSec } : {}),
      },
    });
  });
}

/** Saves the entered result; the rest keeps counting from the end of the set. */
export function saveSet(db: GymDB, sessionId: string, result: { load: number | null; value: number }) {
  return tx(db, async () => {
    const { session, live } = await load(db, sessionId);
    if (live.phase !== 'entry') return;
    const ex = session.exercises[live.exIdx]!;
    const exercise = await db.exercises.get(ex.exerciseId);
    const side = exercise && sideOfSet(exercise, (await setsFor(db, sessionId, ex.exerciseId)).length);
    await logSet(
      db,
      {
        sessionId,
        exerciseId: ex.exerciseId,
        startedAt: live.setStartedAt ?? live.since,
        endedAt: live.since,
        load: result.load,
        value: result.value,
        ...(side ? { side } : {}),
      },
      session.pauses,
    );
    const rest: LiveState = { exIdx: live.exIdx, phase: 'rest', since: live.since, ...keepChosen(live, live.exIdx) };
    if (live.restSec !== undefined) rest.restSec = live.restSec;
    await db.sessions.update(sessionId, { live: rest });
  });
}

/** "+10 s": lengthens only the current rest. */
export function addRest(db: GymDB, sessionId: string, seconds = 10) {
  return tx(db, async () => {
    const { live } = await load(db, sessionId);
    if ((live.phase !== 'rest' && live.phase !== 'entry') || live.restSec === undefined) return;
    await db.sessions.update(sessionId, { live: { ...live, restSec: live.restSec + seconds } });
  });
}

/**
 * "Pomiń ćwiczenie": the coming exercise is not proposed any more in this workout (not available
 * during a set). Sets already saved stay, and it can still be chosen with goToExercise.
 */
export function skipExercise(db: GymDB, sessionId: string) {
  return tx(db, async () => {
    const { session, live } = await load(db, sessionId);
    if (live.phase === 'set' || live.phase === 'entry' || live.extra) return;
    const sets = await allSets(db, sessionId);
    const skipped = workoutView(session, sets, live.since)?.nextSetExIdx ?? null;
    if (skipped === null) return;
    const next = nextToDo(session, sets, live.exIdx, skipped);
    if (skipped === live.exIdx && next === null) return; // the only one left: finish instead
    const { restSec: _old, ...rest } = live;
    await db.sessions.update(sessionId, {
      exercises: session.exercises.map((e, i) => (i === skipped ? { ...e, skipped: true } : e)),
      live: {
        exIdx: skipped === live.exIdx ? next! : live.exIdx,
        phase: rest.phase,
        since: rest.since,
        // Keep counting the break; its suggested length becomes the next exercise's rest.
        ...(live.phase === 'rest' && next !== null ? { restSec: session.exercises[next]!.restSec } : {}),
        ...keepChosen(live, skipped),
      },
    });
  });
}

/**
 * Goes to any exercise of the workout, e.g. when a machine is taken (not available during a set).
 * The one left keeps its sets and is proposed again later. In one already done the coming set is
 * an extra one. The order in the plan does not change.
 */
export function goToExercise(db: GymDB, sessionId: string, exIdx: number) {
  return tx(db, async () => {
    const { session, live } = await load(db, sessionId);
    if (live.phase === 'set' || live.phase === 'entry') return;
    const exercise = session.exercises[exIdx];
    const sets = await allSets(db, sessionId);
    if (!exercise || workoutView(session, sets, live.since)?.nextSetExIdx === exIdx) return;
    await db.sessions.update(sessionId, {
      exercises: session.exercises.map((e, i) => {
        const { skipped: _skipped, ...chosen } = e;
        return i === exIdx ? chosen : e;
      }),
      live: {
        exIdx,
        phase: live.phase,
        since: live.since,
        ...(live.phase === 'rest' ? { restSec: exercise.restSec } : {}),
        ...(exerciseStatus(session, sets, exIdx) === 'done' ? { extra: true } : {}),
        ...keepChosen(live),
      },
    });
  });
}

/** Corrects a saved set (spec §7: "Mogę poprawić zapisaną serię"). Works after the workout too. */
export async function updateSet(db: GymDB, setId: string, result: { load: number | null; value: number }) {
  await db.sets.update(setId, { load: result.load, value: result.value });
}

/** At most this many sets of one exercise in a workout. */
const MAX_SETS = 50;

type Result = { load: number | null; value: number };
export interface SetChanges {
  /** Ids of sets. */
  removed?: string[];
  corrected?: { setId: string; result: Result }[];
  added?: Result[];
}

/**
 * Changes one exercise of a finished workout: takes sets off, corrects them and adds new ones after
 * them. All of it or nothing. The sets that stay keep their places in the order, so also their
 * sides. Without any set left the exercise counts as left out; one with a set is done again. An
 * exercise that was not in the workout is put at its end; without sets it is gone from it.
 */
export async function changeSets(
  db: GymDB,
  sessionId: string,
  exerciseId: string,
  { removed = [], corrected = [], added = [] }: SetChanges,
): Promise<void> {
  await db.transaction('rw', [db.sessions, db.sets, db.exercises], async () => {
    const session = await db.sessions.get(sessionId);
    const exercise = await db.exercises.get(exerciseId);
    if (!session || session.status !== 'done' || !exercise) throw new Error('Nie ma takiego ćwiczenia w treningu');
    const entries = session.exercises.some((e) => e.exerciseId === exerciseId)
      ? session.exercises
      : [...session.exercises, addedExercise(exercise, added.length)];
    const place = entries.findIndex((e) => e.exerciseId === exerciseId);

    const sets = await db.sets.where('sessionId').equals(sessionId).toArray();
    const own = sets.filter((s) => s.exerciseId === exerciseId);
    if ([...removed, ...corrected.map((c) => c.setId)].some((id) => !own.some((s) => s.id === id))) throw new Error('Nie ma takiej serii');
    const left = own.filter((s) => !removed.includes(s.id));
    if (left.length + added.length > MAX_SETS) throw new Error('Za dużo serii');

    await db.sets.bulkDelete(removed);
    for (const { setId, result } of corrected) if (!removed.includes(setId)) await updateSet(db, setId, result);
    // Right after its last set, or after the exercises before it; not a time, only the order.
    const before = new Set(entries.slice(0, place).map((e) => e.exerciseId));
    const earlier = left.length > 0 ? left : sets.filter((s) => before.has(s.exerciseId));
    const from = Math.max(session.startedAt, ...earlier.map((s) => s.endedAt));
    const first = Math.max(-1, ...left.map((s) => s.idx)) + 1;
    await db.sets.bulkAdd(
      added.map(({ load, value }, i) => {
        const side = sideOfSet(exercise, first + i);
        const at = from + 1 + i;
        return { id: newId(), sessionId, exerciseId, idx: first + i, startedAt: at, endedAt: at, load, value, restBeforeSec: null, addedLater: true, ...(side ? { side } : {}) };
      }),
    );

    const none = left.length + added.length === 0;
    const timed = left.filter((s) => !s.addedLater);
    await db.sessions.update(sessionId, {
      exercises: entries.flatMap((e, i) => {
        if (i !== place) return [e];
        if (none && e.addedLater) return [];
        const { skipped: _skipped, startedAt, endedAt, ...rest } = e;
        if (none) return [{ ...rest, skipped: true }];
        if (startedAt === undefined || endedAt === undefined || timed.length === 0) return [rest];
        // Its time is that of the sets that are left.
        return [{ ...rest, startedAt: Math.min(...timed.map((s) => s.startedAt)), endedAt: Math.max(...timed.map((s) => s.endedAt)) }];
      }),
    });
  });
}

/** An exercise put into a finished workout. There was no target; the next one comes only from its results. */
const addedExercise = (exercise: Exercise, sets: number): SessionExercise => ({
  exerciseId: exercise.id,
  plannedSets: sets,
  restSec: DEFAULT_REST_SEC,
  target: { load: null, value: exercise.lower },
  firstTime: true,
  addedLater: true,
});

/**
 * Ends the workout. A set that is running or not yet entered is discarded. Exercise times
 * (first set start → last set end) are stored on the session.
 */
export function finishWorkout(db: GymDB, sessionId: string, now: number) {
  return tx(db, async () => {
    const { session } = await load(db, sessionId, { allowPaused: true });
    const sets = await db.sets.where('sessionId').equals(sessionId).toArray();
    let allPlannedDone = true;
    const exercises = session.exercises.map((e) => {
      const own = sets.filter((s) => s.exerciseId === e.exerciseId);
      if (own.length < e.plannedSets) allPlannedDone = false;
      const { skipped: _skipped, ...done } = e;
      if (own.length === 0) return { ...done, skipped: true };
      return {
        ...done,
        startedAt: Math.min(...own.map((s) => s.startedAt)),
        endedAt: Math.max(...own.map((s) => s.endedAt)),
      };
    });
    const { live: _drop, ...rest } = session;
    await db.sessions.put({
      ...rest,
      exercises,
      status: 'done',
      endedAt: now,
      endedEarly: !allPlannedDone,
      ...(session.warmupEndedAt === undefined ? { warmupEndedAt: now } : {}),
      // Finished while paused: the pause ends with the workout.
      ...(isPaused(session) ? { pauses: session.pauses!.map((p) => (p.to === undefined ? { ...p, to: now } : p)) } : {}),
    });
  });
}

/** Throws away an active workout and its sets (e.g. started by mistake). */
export function discardWorkout(db: GymDB, sessionId: string) {
  return tx(db, async () => {
    await db.sets.where('sessionId').equals(sessionId).delete();
    await db.sessions.delete(sessionId);
  });
}

/**
 * Deletes a finished workout and its sets (e.g. one finished by mistake). Everything derived
 * from history — queue position, next targets, records, weekly counts — is computed from the
 * remaining workouts, so it all goes back to how it was before this workout.
 * An unfinished workout is removed with discardWorkout instead.
 */
export function deleteWorkout(db: GymDB, sessionId: string) {
  return tx(db, async () => {
    const session = await db.sessions.get(sessionId);
    if (!session) return;
    if (session.status !== 'done') throw new Error('Trwający trening można tylko odrzucić');
    await db.sets.where('sessionId').equals(sessionId).delete();
    await db.sessions.delete(sessionId);
  });
}

/** "Pauza": stops all clocks of the workout (works in every phase). */
export function pauseWorkout(db: GymDB, sessionId: string, now: number) {
  return tx(db, async () => {
    const { session } = await load(db, sessionId, { allowPaused: true });
    if (isPaused(session)) return;
    await db.sessions.update(sessionId, { pauses: [...(session.pauses ?? []), { from: now }] });
  });
}

/** "Wznów": the clocks continue from where they stopped. */
export function resumeWorkout(db: GymDB, sessionId: string, now: number) {
  return tx(db, async () => {
    const { session } = await load(db, sessionId, { allowPaused: true });
    if (!isPaused(session)) return;
    const pauses = session.pauses!.map((p) => (p.to === undefined ? { ...p, to: Math.max(now, p.from) } : p));
    await db.sessions.update(sessionId, { pauses });
  });
}
