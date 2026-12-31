import type { ExerciseType } from '../db/types';

/** What a new exercise starts with, before anything is typed: the limits (repetitions, or seconds) and the step in kg. */
export function newExerciseValues(type: ExerciseType): { lower: number; upper: number; increment: number } {
  return { ...(type === 'time' ? { lower: 30, upper: 45 } : { lower: 8, upper: 12 }), increment: 2.5 };
}
