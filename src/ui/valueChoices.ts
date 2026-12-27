import type { Exercise } from '../core';

const FEWEST_REPS = 6;
const MOST_REPS = 12;

/**
 * Numbers offered for the result of a set, the same in every set of an exercise. Reps: 6–12,
 * longer if the exercise's limits or the target go beyond it. Seconds: the limits and two steps
 * more on each side, in steps from the target.
 */
export function valueChoices({ type, lower, upper }: Pick<Exercise, 'type' | 'lower' | 'upper'>, target: number, step: number): number[] {
  const time = type === 'time';
  const from = time ? Math.max(1, Math.min(lower, target) - 2 * step) : Math.min(FEWEST_REPS, lower, target);
  const to = time ? Math.max(upper, target) + 2 * step : Math.max(MOST_REPS, upper, target);
  const first = target - Math.floor((target - from) / step) * step;
  return Array.from({ length: Math.floor((to - first) / step) + 1 }, (_, i) => first + i * step);
}
