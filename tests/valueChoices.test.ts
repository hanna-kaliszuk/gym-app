import { describe, expect, it } from 'vitest';
import type { ExerciseType } from '../src/core';
import { valueChoices } from '../src/core/domain/valueChoices';

const ex = (type: ExerciseType, lower: number, upper: number) => ({ type, lower, upper });
const range = (from: number, to: number, step = 1) => Array.from({ length: (to - from) / step + 1 }, (_, i) => from + i * step);

describe('numbers offered for the result of a set', () => {
  it('reps: 6–12 for every type, whatever the target in it', () => {
    for (const type of ['weight', 'assisted', 'bodyweight'] as const)
      for (const target of [8, 10, 12]) expect(valueChoices(ex(type, 8, 12), target, 1)).toEqual(range(6, 12));
  });

  it('reps: longer when the limits go beyond it', () => {
    for (const target of [10, 15]) expect(valueChoices(ex('bodyweight', 10, 15), target, 1)).toEqual(range(6, 15));
    expect(valueChoices(ex('assisted', 5, 8), 7, 1)).toEqual(range(5, 12));
  });

  it('a target outside the limits is still there', () => {
    expect(valueChoices(ex('weight', 8, 12), 4, 1)).toEqual(range(4, 12));
    expect(valueChoices(ex('weight', 8, 12), 14, 1)).toEqual(range(6, 14));
  });

  it('seconds: the limits and two steps more on each side, always with the result', () => {
    expect(valueChoices(ex('time', 30, 45), 30, 5)).toEqual(range(20, 55, 5));
    expect(valueChoices(ex('time', 30, 45), 45, 5)).toEqual(range(20, 55, 5));
    expect(valueChoices(ex('time', 30, 45), 38, 5)).toEqual([20, 25, 30, 35, 38, 40, 45, 50, 55]);
    // "Koniec serii" tapped much too late: one number more, not a hundred
    expect(valueChoices(ex('time', 30, 45), 600, 5)).toEqual([...range(20, 55, 5), 600]);
    expect(valueChoices(ex('time', 5, 10), 5, 5)).toEqual([5, 10, 15, 20]);
  });
});
