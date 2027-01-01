import type { Exercise, SetLog, Side } from '../db/types';
import type { SetResult } from './workoutScreen';
import { sideOfSet } from './workoutView';

/* Correcting a finished workout: its sets and its exercises. */

/** What changes in the sets of one exercise. */
export interface SetChanges {
  /** Ids of sets. */
  removed?: string[];
  corrected?: { setId: string; result: SetResult }[];
  added?: SetResult[];
}

/** A set as typed in; `set` = the saved one it corrects, without it a new one. */
export interface TypedSet {
  set?: SetLog;
  result: SetResult;
}

/** The place of the first new set: after the last one that stays, also when some before it are taken off. */
export const nextSetIdx = (kept: Pick<SetLog, 'idx'>[]): number => Math.max(-1, ...kept.map((s) => s.idx)) + 1;

/** The side of each row, in order; undefined in the list = a new set. A set taken off does not move the sides of the others. */
export function sidesOfSets(exercise: Pick<Exercise, 'unilateral'>, rows: (Pick<SetLog, 'idx' | 'side'> | undefined)[]): (Side | undefined)[] {
  let next = nextSetIdx(rows.filter((r) => r !== undefined));
  return rows.map((set) => (set ? (set.side ?? sideOfSet(exercise, set.idx)) : sideOfSet(exercise, next++)));
}

/** From what was saved to what is typed in now. A set with the same result is not a change. */
export function setChanges(saved: SetLog[], typed: TypedSet[]): Required<SetChanges> {
  return {
    removed: saved.filter((s) => !typed.some((t) => t.set?.id === s.id)).map((s) => s.id),
    corrected: typed.flatMap(({ set, result }) => (set && (set.load !== result.load || set.value !== result.value) ? [{ setId: set.id, result }] : [])),
    added: typed.flatMap(({ set, result }) => (set ? [] : [result])),
  };
}

/** Exercises that can still be added to the workout: each is in it once. The order stays. */
export const notInWorkout = <T extends { exercise: Pick<Exercise, 'id'> }>(library: T[], inWorkout: { exercise: Pick<Exercise, 'id'> }[]): T[] =>
  library.filter((x) => !inWorkout.some((e) => e.exercise.id === x.exercise.id));
