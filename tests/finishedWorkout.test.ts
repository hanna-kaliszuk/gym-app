import { describe, expect, it } from 'vitest';
import type { SetLog } from '../src/core';
import { nextSetIdx, notInWorkout, setChanges, sidesOfSets } from '../src/core/domain/finishedWorkout';

const set = (idx: number, load: number | null, value: number, side?: 'L' | 'P'): SetLog => ({
  id: `s${idx}`, sessionId: 'w', exerciseId: 'e', idx, startedAt: idx, endedAt: idx, load, value, restBeforeSec: null, ...(side ? { side } : {}),
});
const ONE_SIDED = { unilateral: true };

describe('correcting a finished workout', () => {
  it('a new set comes after the last one that stays', () => {
    expect([nextSetIdx([]), nextSetIdx([set(0, 40, 8), set(3, 40, 8)])]).toEqual([0, 4]);
  });

  it('sides take turns; a set taken off does not move the others', () => {
    const [a, b, c] = [set(0, 10, 8, 'L'), set(1, 10, 8, 'P'), set(2, 10, 8, 'L')];
    expect(sidesOfSets(ONE_SIDED, [a, b, c, undefined, undefined])).toEqual(['L', 'P', 'L', 'P', 'L']);
    expect(sidesOfSets(ONE_SIDED, [b, c, undefined])).toEqual(['P', 'L', 'P']);
    expect(sidesOfSets(ONE_SIDED, [a, undefined])).toEqual(['L', 'P']);
    expect(sidesOfSets(ONE_SIDED, [undefined, undefined])).toEqual(['L', 'P']);
    expect(sidesOfSets(ONE_SIDED, [set(1, 10, 8)])).toEqual(['P']); // saved without its side
    expect(sidesOfSets({ unilateral: false }, [set(0, 10, 8), undefined])).toEqual([undefined, undefined]);
  });

  it('only what is different is a change', () => {
    const saved = [set(0, 40, 8), set(1, 40, 7), set(2, 40, 6)];
    const typed = [{ set: saved[0], result: { load: 40, value: 8 } }, { set: saved[2], result: { load: 42.5, value: 6 } }, { result: { load: 45, value: 5 } }];
    expect(setChanges(saved, typed)).toEqual({ removed: ['s1'], corrected: [{ setId: 's2', result: { load: 42.5, value: 6 } }], added: [{ load: 45, value: 5 }] });
    expect(setChanges(saved, [])).toEqual({ removed: ['s0', 's1', 's2'], corrected: [], added: [] });
    expect(setChanges([], [])).toEqual({ removed: [], corrected: [], added: [] });
  });

  it('exercises to add: those not in it yet, in the same order', () => {
    const of = (...ids: string[]) => ids.map((id) => ({ exercise: { id } }));
    expect(notInWorkout(of('c', 'a', 'b'), of('a'))).toEqual(of('c', 'b'));
  });
});
