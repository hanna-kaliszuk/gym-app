import type { GymDB } from './db';
import { logSet } from './repo';
import type { LiveState, Session, SetLog } from './types';
import { isPaused } from '../domain/pauses';
import { restAfterSet, sideOfSet, workoutView } from '../domain/workoutView';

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

/** The load chosen during the rest, as long as it is for this exercise or a later one. */
const chosenFrom = ({ chosen }: LiveState, exIdx: number): Pick<LiveState, 'chosen'> =>
  chosen && chosen.exIdx >= exIdx ? { chosen } : {};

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
 * starts the first set of the next exercise, unless `extra` is set (a set beyond the plan).
 */
export function startSet(db: GymDB, sessionId: string, now: number, opts: { extra?: boolean } = {}) {
  return tx(db, async () => {
    const { session, live } = await load(db, sessionId);
    if (live.phase === 'set' || live.phase === 'entry') return;
    let exIdx = live.exIdx;
    if (live.phase === 'warmup') {
      await db.sessions.update(sessionId, { warmupEndedAt: now });
    }
    const current = session.exercises[exIdx]!;
    const done = (await setsFor(db, sessionId, current.exerciseId)).length;
    let extra = false;
    if (done >= current.plannedSets) {
      if (opts.extra) extra = true;
      else if (exIdx < session.exercises.length - 1) exIdx++;
      else return; // nothing left: the screen offers "Zakończ trening"
    }
    await db.sessions.update(sessionId, {
      live: { exIdx, phase: 'set', since: now, setStartedAt: now, ...(extra ? { extra } : {}), ...chosenFrom(live, exIdx) },
    });
  });
}

/** Sets the load of the coming set, before it starts; null = not known (the field was cleared). */
export function chooseLoad(db: GymDB, sessionId: string, kg: number | null) {
  return tx(db, async () => {
    const { session, live } = await load(db, sessionId);
    if (live.phase !== 'ready' && live.phase !== 'rest') return;
    const sets = await db.sets.where('sessionId').equals(sessionId).toArray();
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
    const ex = session.exercises[live.exIdx]!;
    const doneAfter = (await setsFor(db, sessionId, ex.exerciseId)).length + 1;
    const restSec = restAfterSet(session, live.exIdx, doneAfter);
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
    const rest: LiveState = { exIdx: live.exIdx, phase: 'rest', since: live.since, ...chosenFrom(live, live.exIdx + 1) };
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

/** "Pomiń ćwiczenie": moves on to the next exercise (not available during a set). */
export function skipExercise(db: GymDB, sessionId: string) {
  return tx(db, async () => {
    const { session, live } = await load(db, sessionId);
    if (live.phase === 'set' || live.phase === 'entry') return;
    if (live.exIdx >= session.exercises.length - 1) return;
    const ex = session.exercises[live.exIdx]!;
    const done = (await setsFor(db, sessionId, ex.exerciseId)).length;
    const exercises = session.exercises.map((e, i) => (i === live.exIdx && done === 0 ? { ...e, skipped: true } : e));
    const exIdx = live.exIdx + 1;
    const next = exercises[exIdx]!;
    // Keep counting the break; its suggested length becomes the next exercise's rest.
    const newLive: LiveState =
      live.phase === 'rest'
        ? { exIdx, phase: 'rest', since: live.since, restSec: next.restSec, ...chosenFrom(live, exIdx) }
        : { exIdx, phase: live.phase, since: live.since, ...chosenFrom(live, exIdx) };
    await db.sessions.update(sessionId, { exercises, live: newLive });
  });
}

/** Corrects a saved set (spec §7: "Mogę poprawić zapisaną serię"). Works after the workout too. */
export async function updateSet(db: GymDB, setId: string, result: { load: number | null; value: number }) {
  await db.sets.update(setId, { load: result.load, value: result.value });
}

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
      if (own.length === 0) return { ...e, skipped: true };
      return {
        ...e,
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
