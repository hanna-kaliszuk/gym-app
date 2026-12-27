import type { Exercise, SessionExercise, SetLog, Target } from '../db/types';
import { roundLoad, sameLoad } from './numbers';

export interface LastPerformance {
  /** The exercise entry of the most recent finished workout that has sets for it. */
  sessionExercise: SessionExercise;
  /** All sets logged for that exercise in that workout. */
  sets: SetLog[];
}

/** One load for all sets; `value` is the target of the first set. */
export interface ProposedTarget extends Target {
  /** Target reps/seconds of every planned set, in order. */
  setValues: number[];
  /** True when there is no usable history (rule 1: the user enters the load). */
  firstTime: boolean;
}

type ProgressionExercise = Pick<Exercise, 'type' | 'lower' | 'upper' | 'increment' | 'startLoad'>;

/** Step of a set's target: +1 rep, or +5 s for time exercises. */
export function valueStep(type: Exercise['type']): number {
  return type === 'time' ? 5 : 1;
}

/** Types where load is optional and 0 means "no added load". */
function loadIsOptional(type: Exercise['type']): boolean {
  return type === 'bodyweight' || type === 'time';
}

/** Is load `a` harder than `b`? With assistance less is harder. */
function harder(type: Exercise['type'], a: number, b: number): boolean {
  if (sameLoad(a, b)) return false;
  return type === 'assisted' ? a < b : a > b;
}

const clamp = (n: number, { lower, upper }: Pick<Exercise, 'lower' | 'upper'>) => Math.max(lower, Math.min(upper, n));

/** Target after a set with result `value`; seconds are rounded down to full 5 s. */
function stepUp(ex: ProgressionExercise, value: number): number {
  const step = valueStep(ex.type);
  return clamp(Math.floor((value + step) / step) * step, ex);
}

/** Target of one set (0-based). Extra sets have the one of the last planned set. */
export function targetOfSet(se: Pick<SessionExercise, 'target' | 'setValues'>, index: number): Target {
  // Workouts saved before targets were per set have only one, for all sets.
  const values = se.setValues ?? [];
  return { load: se.target.load, value: values[Math.min(index, values.length - 1)] ?? se.target.value };
}

/**
 * Computes the targets for the next workout of an exercise from its most recent performance:
 * one load for all sets, and reps/seconds for each set. Pure function — see spec §6.
 *
 * - Only planned sets count (extra sets are ignored).
 * - Load: the hardest one that at least half of the sets reached with ≥ the lower limit (a set at
 *   a harder load counts too), so the sets even out. None → the previous load.
 * - All planned sets done at that load and ≥ upper → load changed by the increment, every set back
 *   to lower (at 0 load or 0 assistance they stay at the upper limit instead).
 * - Otherwise each set: its own last result + step, between the limits. A set done with an easier
 *   load starts from the lower limit; one done with a harder load does not go below its previous target.
 */
export function nextTarget(
  ex: ProgressionExercise,
  last: LastPerformance | null,
  plannedSets = last?.sessionExercise.plannedSets ?? 1,
): ProposedTarget {
  const result = (load: number | null, valueOf: (set: number) => number, firstTime = false): ProposedTarget => {
    const setValues = Array.from({ length: plannedSets }, (_, i) => valueOf(i));
    return { load, value: setValues[0] ?? ex.lower, setValues, firstTime };
  };

  const se = last?.sessionExercise;
  const planned = [...(last?.sets ?? [])]
    .sort((a, b) => a.idx - b.idx)
    .slice(0, se?.plannedSets)
    .map((s) => ({ load: roundLoad(s.load ?? 0), value: s.value }));
  if (!se || planned.length === 0) {
    return result(ex.startLoad ?? (loadIsOptional(ex.type) ? 0 : null), () => ex.lower, true);
  }

  const reached = planned
    .filter((s) => s.value >= ex.lower)
    .map((s) => s.load)
    .sort((a, b) => (harder(ex.type, a, b) ? -1 : harder(ex.type, b, a) ? 1 : 0));
  const previous = se.firstTime ? null : se.target.load;
  const base = reached[Math.ceil(planned.length / 2) - 1] ?? previous ?? reached[0] ?? planned[planned.length - 1]!.load;

  const allAtUpper =
    planned.length >= se.plannedSets && planned.every((s) => s.value >= ex.upper && !harder(ex.type, base, s.load));
  if (allAtUpper) {
    // Nothing to add to (no load) or to take away (no assistance) → stay at the upper limit.
    if (sameLoad(base, 0) && ex.type !== 'weight') return result(0, () => ex.upper);
    const load = ex.type === 'assisted' ? Math.max(0, base - ex.increment) : base + ex.increment;
    return result(roundLoad(load), () => ex.lower);
  }

  /** The target the set had last time, as far as it still makes sense with the new load. */
  const previousValue = (i: number) =>
    previous === null || harder(ex.type, base, previous) ? ex.lower : clamp(targetOfSet(se, i).value, ex);

  const valueOf = (i: number): number => {
    const set = planned[i];
    // Sets not done last time keep their target; ones added to the plan copy the set before them.
    if (!set) return i < se.plannedSets ? previousValue(i) : valueOf(se.plannedSets - 1);
    if (harder(ex.type, base, set.load)) return ex.lower;
    if (sameLoad(set.load, base)) return stepUp(ex, set.value);
    return Math.max(stepUp(ex, set.value), previousValue(i));
  };
  return result(base, valueOf);
}

/**
 * Target of a set during the workout. After changing the load it shows the new one, with the last
 * result at that load today; before there is any: the lower limit if it is harder than planned,
 * the planned reps if it is easier.
 */
export function targetDuringWorkout(
  ex: ProgressionExercise,
  se: Pick<SessionExercise, 'target' | 'setValues'>,
  done: Pick<SetLog, 'load' | 'value'>[],
  index: number,
  /** Chosen for this set; null = nothing chosen, so the load used last. */
  chosenLoad: number | null,
): Target {
  const planned = targetOfSet(se, index);
  const load = chosenLoad ?? done[done.length - 1]?.load ?? planned.load;
  if (load === null || (planned.load !== null && sameLoad(load, planned.load))) return planned;
  const today = done.filter((s) => sameLoad(s.load, load)).at(-1);
  if (today) return { load, value: clamp(today.value, ex) };
  return { load, value: planned.load === null || harder(ex.type, load, planned.load) ? ex.lower : planned.value };
}
