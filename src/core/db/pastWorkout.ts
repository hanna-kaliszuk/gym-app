import { newId, type GymDB } from './db';
import { activePlans, checkPastDay } from './plans';
import type { Exercise, Session, SetLog, Side } from './types';
import { nextInQueue } from '../domain/queue';
import { sideOfSet } from '../domain/workoutView';

/*
 * A workout written down afterwards, for today or any earlier day. Only what the user knows is
 * saved: the results and, if remembered, the hour. The times of sets, rests and of the whole
 * workout stay unknown (see Session.addedLater).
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
  /** 'HH:MM'; null = not remembered. */
  hour: string | null;
  /** By the id of the exercise; one without sets was skipped. */
  results: Record<string, PastResult[]>;
}

const MAX_SETS = 50;

const startOf = (date: string, hour = '00:00'): Date => {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const [h, min] = hour.split(':').map(Number) as [number, number];
  return new Date(y, m - 1, d, h, min);
};

export function checkHour(hour: string | null): void {
  if (hour !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(hour)) throw new Error('Nieprawidłowa godzina');
}

/** Without the hour it is noon, only to have a place in the order among `sessions`; the screen does not show it. */
export function pastStart(date: string, hour: string | null, sessions: Pick<Session, 'startedAt'>[], now: number): number {
  if (hour !== null) {
    const at = startOf(date, hour).getTime();
    if (at > now) throw new Error('Ta godzina jeszcze nie minęła');
    return at;
  }
  let at = Math.min(startOf(date, '12:00').getTime(), now);
  while (sessions.some((s) => s.startedAt === at)) at -= 1000;
  return at;
}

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
  const { planId, date, hour, results } = input;
  checkPastDay(date, now);
  checkHour(hour);
  for (const sets of Object.values(results)) {
    const good = ({ load, value }: PastResult) =>
      (load === null || (Number.isFinite(load) && load >= 0)) && Number.isInteger(value) && value >= 0;
    if (sets.length > MAX_SETS || !sets.every(good)) throw new Error('Nieprawidłowy wynik serii');
  }

  return db.transaction('rw', [db.sessions, db.sets, db.plans, db.exercises], async () => {
    const plan = await db.plans.get(planId);
    if (!plan) throw new Error('Nie ma takiego planu');
    const sessions = await db.sessions.toArray();

    const startedAt = pastStart(date, hour, sessions, now);

    const next = nextInQueue(await activePlans(db), sessions.filter((s) => s.startedAt < startedAt));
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
      ...(hour === null ? { hourUnknown: true } : {}),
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
    if (sets.length === 0) throw new Error('Wpisz wyniki co najmniej jednego ćwiczenia');
    await db.sessions.add(session);
    await db.sets.bulkAdd(sets);
    return session;
  });
}
