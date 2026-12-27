import type { Exercise, Session, SessionExercise, SetLog, Side } from '../db/types';
import { activeMs, isPaused } from './pauses';

type SetOwner = Pick<SetLog, 'sessionId' | 'exerciseId'>;

function doneCount(session: Session, sets: SetOwner[], exIdx: number): number {
  const { exerciseId } = session.exercises[exIdx]!;
  return sets.filter((s) => s.sessionId === session.id && s.exerciseId === exerciseId).length;
}

/** done = all planned sets saved; skipped = not today (never proposed, but can still be chosen). */
export type ExerciseStatus = 'todo' | 'done' | 'skipped';

export function exerciseStatus(session: Session, sets: SetOwner[], exIdx: number): ExerciseStatus {
  const exercise = session.exercises[exIdx]!;
  if (doneCount(session, sets, exIdx) >= exercise.plannedSets) return 'done';
  return exercise.skipped ? 'skipped' : 'todo';
}

/**
 * The exercise to propose: the first one in the plan still to do, apart from `except`. So one
 * left for later (e.g. the machine was taken) comes back right after the exercise done instead.
 */
export function nextToDo(session: Session, sets: SetOwner[], ...except: number[]): number | null {
  const i = session.exercises.findIndex((_, n) => !except.includes(n) && exerciseStatus(session, sets, n) === 'todo');
  return i < 0 ? null : i;
}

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
  /** Exercise the primary button will start a set for (current, or next after plannedDone). */
  nextSetExIdx: number | null;
  /** The exercise proposed after the current one (see nextToDo). It may already have some sets. */
  nextExIdx: number | null;
  nextExercise: SessionExercise | null;
  /** The one proposed after that. */
  afterNextExercise: SessionExercise | null;
  /** Seconds since the phase started (count-up). */
  phaseElapsedSec: number;
  /** Rest countdown: seconds left (negative = overtime). null when there is no countdown. */
  restLeftSec: number | null;
  totalElapsedSec: number;
  /** How long the set being entered took; null in other phases. */
  setSec: number | null;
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
  const nextExIdx = nextToDo(session, sets, live.exIdx);
  const afterNextIdx = nextExIdx === null ? null : nextToDo(session, sets, live.exIdx, nextExIdx);
  const inSet = live.phase === 'set' || live.phase === 'entry';

  let nextSetExIdx: number | null = live.exIdx;
  if (!inSet && plannedDone && !live.extra) nextSetExIdx = nextExIdx;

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
    nextSetExIdx,
    nextExIdx,
    nextExercise: nextExIdx === null ? null : session.exercises[nextExIdx]!,
    afterNextExercise: afterNextIdx === null ? null : session.exercises[afterNextIdx]!,
    phaseElapsedSec: active(live.since),
    restLeftSec,
    totalElapsedSec: active(session.startedAt),
    setSec: live.phase === 'entry' ? sec(activeMs(session.pauses, live.setStartedAt ?? live.since, live.since)) : null,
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

/** Rest countdown after the set just done (not in `sets` yet): current exercise's rest, or the next exercise's (spec §7). */
export function restAfterSet(session: Session, sets: SetOwner[], exIdx: number): number | undefined {
  const ex = session.exercises[exIdx]!;
  if (doneCount(session, sets, exIdx) + 1 < ex.plannedSets) return ex.restSec;
  const next = nextToDo(session, sets, exIdx);
  return next === null ? undefined : session.exercises[next]!.restSec;
}
