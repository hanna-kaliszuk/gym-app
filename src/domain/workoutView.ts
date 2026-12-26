import type { Session, SessionExercise, SetLog, Target } from '../db/types';

export interface WorkoutView {
  phase: NonNullable<Session['live']>['phase'];
  exIdx: number;
  exercise: SessionExercise;
  /** Sets saved for the current exercise. */
  setsDone: SetLog[];
  /** 1-based number of the set that is next / running / being entered. */
  setNumber: number;
  plannedSets: number;
  /** All planned sets of the current exercise are saved. */
  plannedDone: boolean;
  isLastExercise: boolean;
  /** Exercise the primary button will start a set for (current, or next after plannedDone). */
  nextSetExIdx: number | null;
  /** Shown at the bottom: the next exercise in the plan. */
  nextExercise: SessionExercise | null;
  /** Seconds since the phase started (count-up). */
  phaseElapsedSec: number;
  /** Rest countdown: seconds left (negative = overtime). null when there is no countdown. */
  restLeftSec: number | null;
  totalElapsedSec: number;
  target: Target;
}

const sec = (ms: number) => Math.floor(ms / 1000);

/** Everything the active-workout screen shows, derived from saved timestamps only. */
export function workoutView(session: Session, sets: SetLog[], now: number): WorkoutView | null {
  const live = session.live;
  if (session.status !== 'active' || !live) return null;
  const exercise = session.exercises[live.exIdx];
  if (!exercise) return null;

  const setsDone = sets
    .filter((s) => s.sessionId === session.id && s.exerciseId === exercise.exerciseId)
    .sort((a, b) => a.idx - b.idx);
  const plannedDone = setsDone.length >= exercise.plannedSets;
  const isLastExercise = live.exIdx >= session.exercises.length - 1;
  const inSet = live.phase === 'set' || live.phase === 'entry';

  let nextSetExIdx: number | null = live.exIdx;
  if (!inSet && plannedDone) nextSetExIdx = isLastExercise ? null : live.exIdx + 1;

  const restLeftSec =
    (live.phase === 'rest' || live.phase === 'entry') && live.restSec !== undefined
      ? live.restSec - sec(now - live.since)
      : null;

  return {
    phase: live.phase,
    exIdx: live.exIdx,
    exercise,
    setsDone,
    setNumber: setsDone.length + 1,
    plannedSets: exercise.plannedSets,
    plannedDone,
    isLastExercise,
    nextSetExIdx,
    nextExercise: session.exercises[live.exIdx + 1] ?? null,
    phaseElapsedSec: Math.max(0, sec(now - live.since)),
    restLeftSec,
    totalElapsedSec: Math.max(0, sec(now - session.startedAt)),
    target: exercise.target,
  };
}

/** Rest countdown after saving a set: current exercise's rest, or the next exercise's (spec §7). */
export function restAfterSet(session: Session, exIdx: number, setsDoneAfter: number): number | undefined {
  const ex = session.exercises[exIdx]!;
  if (setsDoneAfter < ex.plannedSets) return ex.restSec;
  return session.exercises[exIdx + 1]?.restSec;
}
