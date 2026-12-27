import { describe, expect, it } from 'vitest';
import { valueChoices } from '../src/ui/valueChoices';

describe('numbers offered for the result of a set', () => {
  it('weight and assistance: always 6–12, whatever the target in it', () => {
    for (const target of [6, 8, 12]) {
      expect(valueChoices('weight', target, 1)).toEqual([6, 7, 8, 9, 10, 11, 12]);
      expect(valueChoices('assisted', target, 1)).toEqual([6, 7, 8, 9, 10, 11, 12]);
    }
  });

  it('a target outside 6–12 is still there', () => {
    expect(valueChoices('weight', 4, 1)).toEqual([4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(valueChoices('weight', 14, 1)).toEqual([6, 7, 8, 9, 10, 11, 12, 13, 14]);
  });

  it('without weight and in seconds: five numbers around the target, none below 1', () => {
    expect(valueChoices('bodyweight', 15, 1)).toEqual([13, 14, 15, 16, 17]);
    expect(valueChoices('bodyweight', 1, 1)).toEqual([1, 2, 3, 4, 5]);
    expect(valueChoices('time', 40, 5)).toEqual([30, 35, 40, 45, 50]);
  });
});
