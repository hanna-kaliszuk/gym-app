import { describe, expect, it } from 'vitest';
import { validateExercise } from '../src/core/db/plans';
import { newExerciseValues } from '../src/core/domain/newExercise';

describe('what a new exercise starts with', () => {
  it('8–12 repetitions, or 30–45 s; a step of 2.5 kg', () => {
    for (const type of ['weight', 'assisted', 'bodyweight'] as const) expect(newExerciseValues(type)).toEqual({ lower: 8, upper: 12, increment: 2.5 });
    expect(newExerciseValues('time')).toEqual({ lower: 30, upper: 45, increment: 2.5 });
  });

  it('can be saved as it is', () => {
    for (const type of ['weight', 'assisted', 'bodyweight', 'time'] as const)
      expect(validateExercise({ name: 'New', type, unilateral: false, ...newExerciseValues(type) }, [])).toEqual({});
  });
});
