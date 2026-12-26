import type { Exercise, SessionExercise, SetLog, Target } from '../db/types';
import { roundLoad, sameLoad } from './numbers';

export interface LastPerformance {
  /** The exercise entry of the most recent finished workout that has sets for it. */
  sessionExercise: SessionExercise;
  /** All sets logged for that exercise in that workout. */
  sets: SetLog[];
}

export interface ProposedTarget extends Target {
  /** True when there is no usable history (rule 1: the user enters the load). */
  firstTime: boolean;
}

type ProgressionExercise = Pick<Exercise, 'type' | 'lower' | 'upper' | 'increment' | 'startLoad'>;

/** Rep step: +1 rep, or +5 s for time exercises (rule 8). */
export function valueStep(type: Exercise['type']): number {
  return type === 'time' ? 5 : 1;
}

/** Types where load is optional and 0 means "no added load". */
function loadIsOptional(type: Exercise['type']): boolean {
  return type === 'bodyweight' || type === 'time';
}

/**
 * Computes the target (load × reps/seconds) for the next workout of an exercise,
 * from its most recent performance. Pure function — see spec §6.
 *
 * Summary:
 * - Only planned sets count (extra sets are ignored); base load = last planned set's load,
 *   and only sets at that load count.
 * - A set succeeds if it reaches the target; if the load differs from the proposal
 *   (or it is the first workout) it succeeds at ≥ the lower limit.
 * - No success → previous target (or base × lower after a failed first workout).
 * - All planned sets done at base and ≥ upper → change load by the increment, back to lower
 *   (bodyweight/time/assisted at 0 load stay at the upper limit instead).
 * - Otherwise → last successful set + step, capped at upper, same load.
 */
export function nextTarget(ex: ProgressionExercise, last: LastPerformance | null): ProposedTarget {
  const firstTimeLoad = ex.startLoad ?? (loadIsOptional(ex.type) ? 0 : null);
  if (!last || last.sets.length === 0) {
    return { load: firstTimeLoad, value: ex.lower, firstTime: true };
  }

  const { sessionExercise: se } = last;
  const sorted = [...last.sets].sort((a, b) => a.idx - b.idx);
  const planned = sorted.slice(0, se.plannedSets);
  const lastPlanned = planned[planned.length - 1];
  if (!lastPlanned) return { ...se.target, firstTime: false };

  const base = roundLoad(lastPlanned.load ?? 0);
  const deviated = se.firstTime || !sameLoad(base, se.target.load);
  const threshold = deviated ? ex.lower : se.target.value;

  const atBase = planned.filter((s) => sameLoad(s.load, base));
  const successful = atBase.filter((s) => s.value >= threshold);

  // Rule 4 + decision 3: nothing succeeded → same target as last time.
  if (successful.length === 0) {
    if (se.firstTime) return { load: base, value: ex.lower, firstTime: false };
    return { load: se.target.load, value: se.target.value, firstTime: false };
  }

  // Rule 5: all planned sets done, all at base, all ≥ upper.
  const allAtUpper =
    planned.length >= se.plannedSets &&
    atBase.length === planned.length &&
    planned.every((s) => s.value >= ex.upper);

  if (allAtUpper) {
    if (ex.type === 'assisted') {
      // Rule 7: less assistance. At 0 assistance there is nothing left to remove → stay at upper.
      if (sameLoad(base, 0)) return { load: 0, value: ex.upper, firstTime: false };
      return { load: roundLoad(Math.max(0, base - ex.increment)), value: ex.lower, firstTime: false };
    }
    if (loadIsOptional(ex.type) && sameLoad(base, 0)) {
      // Rule 9 / decision 5: no load → stay at the upper limit.
      return { load: 0, value: ex.upper, firstTime: false };
    }
    return { load: roundLoad(base + ex.increment), value: ex.lower, firstTime: false };
  }

  // Rule 3: last successful set (in order of execution) + step, capped at upper.
  const lastSuccess = successful[successful.length - 1]!;
  return {
    load: base,
    value: Math.min(lastSuccess.value + valueStep(ex.type), ex.upper),
    firstTime: false,
  };
}
