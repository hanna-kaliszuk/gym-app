import type { Exercise, Session, SessionExercise, SetLog, Side, Target } from '../db/types';
import { activeMs, isPaused } from './pauses';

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
  /** How long the set being entered took; null in other phases. */
  setSec: number | null;
  target: Target;
  /** Load chosen during the rest, and the exercise it is for. */
  chosen: { exIdx: number; load: number | null } | null;
  /** All clocks are stopped. */
  paused: boolean;
}

const sec = (ms: number) => Math.floor(ms / 1000);

/**
 * Everything the active-workout screen shows, derived from saved timestamps only. All times
 * exclude pauses, so while paused every clock stands still.
 */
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

  const active = (from: number) => sec(activeMs(session.pauses, from, now));
  const restLeftSec =
    (live.phase === 'rest' || live.phase === 'entry') && live.restSec !== undefined ? live.restSec - active(live.since) : null;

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
    phaseElapsedSec: active(live.since),
    restLeftSec,
    totalElapsedSec: active(session.startedAt),
    setSec: live.phase === 'entry' ? sec(activeMs(session.pauses, live.setStartedAt ?? live.since, live.since)) : null,
    target: exercise.target,
    chosen: live.chosen ?? null,
    paused: isPaused(session),
  };
}

/** Sides of a one-sided exercise take turns, always from the left. `index` = 0 for the first set. */
export function sideOfSet(exercise: Pick<Exercise, 'unilateral'>, index: number): Side | undefined {
  if (!exercise.unilateral) return undefined;
  return index % 2 === 0 ? 'L' : 'P';
}

/**
 * Result of a timed set, straight from its clock; null for exercises counted in reps. In
 * one-sided exercises one set is one side, so the time is already per side.
 */
export function measuredValue(exercise: Pick<Exercise, 'type'>, setSec: number | null): number | null {
  return exercise.type === 'time' ? setSec : null;
}

/** Rest countdown after saving a set: current exercise's rest, or the next exercise's (spec §7). */
export function restAfterSet(session: Session, exIdx: number, setsDoneAfter: number): number | undefined {
  const ex = session.exercises[exIdx]!;
  if (setsDoneAfter < ex.plannedSets) return ex.restSec;
  return session.exercises[exIdx + 1]?.restSec;
}
