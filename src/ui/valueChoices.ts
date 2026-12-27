import type { ExerciseType } from '../core';

const FEWEST = 6;
const MOST = 12;

/**
 * Numbers offered for the result of a set. Exercises with weight or assistance: always 6–12 reps,
 * longer only if the target itself is outside of it. Others (reps without weight, seconds), whose
 * targets differ a lot: five numbers around the target, none below 1.
 */
export function valueChoices(type: ExerciseType, target: number, step: number): number[] {
  if (type === 'weight' || type === 'assisted') {
    const from = Math.min(FEWEST, target);
    return Array.from({ length: Math.max(MOST, target) - from + 1 }, (_, i) => from + i);
  }
  const below = Math.max(0, Math.min(2, Math.floor((target - 1) / step)));
  return Array.from({ length: 5 }, (_, i) => target + (i - below) * step);
}
