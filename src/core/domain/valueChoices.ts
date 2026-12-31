import type { Exercise } from '../db/types';

const FEWEST_REPS = 6;
const MOST_REPS = 12;

/**
 * Numbers offered for the result of a set, the same in every set of an exercise. Reps: 6–12,
 * longer if the exercise's limits or the target go beyond it. Seconds: the limits and two steps
 * more on each side; the result is there too, as it is (measured times are rarely round).
 */
export function valueChoices({ type, lower, upper }: Pick<Exercise, 'type' | 'lower' | 'upper'>, target: number, step: number): number[] {
  if (type === 'time') {
    const numbers = new Set([target]);
    for (let n = lower - 2 * step; n <= upper + 2 * step; n += step) if (n > 0) numbers.add(n);
    return [...numbers].sort((a, b) => a - b);
  }
  const from = Math.min(FEWEST_REPS, lower, target);
  return Array.from({ length: Math.max(MOST_REPS, upper, target) - from + 1 }, (_, i) => from + i);
}
