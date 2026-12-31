import { describe, expect, it } from 'vitest';
import { byName, compareNames } from '../src/core/domain/names';

describe('the order of names', () => {
  it('Polish letters come right after the ones without a mark, numbers by their value', () => {
    expect(['Żuraw', 'Plan 10', 'Łydki', 'Zebra', 'Plan 2', 'Luz', 'Ściąganie', 'Martwy ciąg', 'Squat'].sort(compareNames)).toEqual([
      'Luz',
      'Łydki',
      'Martwy ciąg',
      'Plan 2',
      'Plan 10',
      'Squat',
      'Ściąganie',
      'Zebra',
      'Żuraw',
    ]);
  });

  it('of things that have a name', () => {
    expect([{ name: 'Łyżwy' }, { name: 'Marsz' }, { name: 'Lekcja' }].sort(byName).map((x) => x.name)).toEqual(['Lekcja', 'Łyżwy', 'Marsz']);
  });
});
