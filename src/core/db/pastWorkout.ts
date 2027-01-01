import { UserError } from '../domain/errors';
import { newId, type GymDB } from './db';
import { activePlans, checkPastDay } from './plans';
import type { Exercise, Session, SetLog, Side } from './types';
import { checkMinutes } from './workoutTimes';
import { nextInQueue } from '../domain/queue';
import { savedQueueReset } from './queueReset';
import { sideOfSet } from '../domain/workoutView';

/*
 * A workout written down afterwards, for today or any earlier day. Only what the user knows is
 * saved: the results and, if remembered, how long it took. The times of sets and rests stay
 * unknown (see Session.addedLater).
 */

export interface PastResult {
  load: number | null;
  value: number;
}

export interface PastExercise {
  exercise: Exercise;
  /** Sets the plan has now. */
  plannedSets: number;
  /** Results of the last workout before that day, to start from; empty if there was none. */
  sets: (PastResult & { side?: Side })[];
}

export interface PastWorkoutDraft {
  planId: string;
  planName: string;
  /** In the order of the plan. */
  exercises: PastExercise[];
}

export interface PastWorkoutInput {
  planId: string;
  /** 'YYYY-MM-DD' */
  date: string;
  /** How long it took; null = not remembered. */
  minutes: number | null;
  /** By the id of the exercise; one without sets was skipped. */
  results: Record<string, PastResult[]>;
}

const MAX_SETS = 50;

const startOf = (date: string, hour = 0): Date => {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d, hour);
};

/** The exercises of a plan with the results from the time before. Null if there is no such plan. */
export async function pastWorkoutDraft(db: GymDB, planId: string, date: string): Promise<PastWorkoutDraft | null> {
  const plan = await db.plans.get(planId);
  if (!plan) return null;
  const exercises: PastExercise[] = [];
  for (const item of plan.items) {
    const exercise = await db.exercises.get(item.exerciseId);
    if (!exercise) continue;
    const sets = await resultsBefore(db, exercise.id, startOf(date).getTime());
    exercises.push({ exercise, plannedSets: item.sets, sets });
  }
  return { planId, planName: plan.name, exercises };
}

/** Sets of the last finished workout with this exercise that started before `time`. */
async function resultsBefore(db: GymDB, exerciseId: string, time: number): Promise<PastExercise['sets']> {
  const earlier = await db.sets.where('[exerciseId+endedAt]').between([exerciseId, -Infinity], [exerciseId, time]).reverse().toArray();
  for (const id of new Set(earlier.map((s) => s.sessionId))) {
    if ((await db.sessions.get(id))?.status !== 'done') continue;
    return earlier
      .filter((s) => s.sessionId === id)
      .sort((a, b) => a.idx - b.idx)
      .map(({ load, value, side }) => ({ load, value, ...(side ? { side } : {}) }));
  }
  return [];
}

/**
 * Saves it as a finished workout. It moves the queue only if it was that plan's turn then, that
 * is after the workouts before it. Throws with a Polish message; then nothing is saved.
 */
export async function savePastWorkout(db: GymDB, input: PastWorkoutInput, now: number): Promise<Session> {
  const { planId, date, minutes, results } = input;
  checkPastDay(date, now);
  if (minutes !== null) checkMinutes(minutes);
  for (const sets of Object.values(results)) {
    const good = ({ load, value }: PastResult) =>
      (load === null || (Number.isFinite(load) && load >= 0)) && Number.isInteger(value) && value >= 0;
    if (sets.length > MAX_SETS || !sets.every(good)) throw new UserError('Nieprawidłowy wynik serii');
  }

  return db.transaction('rw', [db.sessions, db.sets, db.plans, db.exercises, db.settings], async () => {
    const plan = await db.plans.get(planId);
    if (!plan) throw new UserError('Nie ma takiego planu');
    const sessions = await db.sessions.toArray();

    // Noon, only to have a place in the order: the hour is shown nowhere.
    const length = (minutes ?? 0) * 60_000;
    let startedAt = Math.max(startOf(date).getTime(), Math.min(startOf(date, 12).getTime(), now - length));
    while (sessions.some((s) => s.startedAt === startedAt)) startedAt -= 1000;

    // Before a reset of the queue the turns were still the old ones.
    const reset = await savedQueueReset(db);
    const before = sessions.filter((s) => s.startedAt < startedAt);
    const next = nextInQueue(await activePlans(db), before, reset && reset.from <= startedAt ? reset : null);
    const inQueue = next?.plan.id === plan.id;

    const session: Session = {
      id: newId(),
      planId: plan.id,
      planName: plan.name,
      inQueue,
      queueWeekday: inQueue ? next.weekday : null,
      status: 'done',
      startedAt,
      addedLater: true,
      ...(minutes === null ? {} : { endedAt: startedAt + length }),
      exercises: [],
    };
    const sets: SetLog[] = [];
    for (const item of plan.items) {
      const exercise = await db.exercises.get(item.exerciseId);
      if (!exercise) continue;
      const own = results[exercise.id] ?? [];
      session.exercises.push({
        exerciseId: exercise.id,
        plannedSets: item.sets,
        restSec: item.restSec,
        // There was no target; the next one comes only from the results, as after a first time.
        target: { load: null, value: exercise.lower },
        firstTime: true,
        ...(own.length === 0 ? { skipped: true } : {}),
      });
      own.forEach(({ load, value }, idx) => {
        const side = sideOfSet(exercise, idx);
        // Not a time, only the order: one millisecond after another.
        const at = startedAt + sets.length;
        sets.push({ id: newId(), sessionId: session.id, exerciseId: exercise.id, idx, startedAt: at, endedAt: at, load, value, restBeforeSec: null, ...(side ? { side } : {}) });
      });
    }
    if (sets.length === 0) throw new UserError('Wpisz wyniki co najmniej jednego ćwiczenia');
    await db.sessions.add(session);
    await db.sets.bulkAdd(sets);
    return session;
  });
}
