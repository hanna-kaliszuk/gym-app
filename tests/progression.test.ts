import { describe, expect, it } from 'vitest';
import type { Exercise, SessionExercise, SetLog, Target } from '../src/core/db/types';
import { nextTarget, targetDuringWorkout, targetOfSet } from '../src/core/domain/progression';

type Ex = Pick<Exercise, 'type' | 'lower' | 'upper' | 'increment' | 'startLoad'>;

const weight812: Ex = { type: 'weight', lower: 8, upper: 12, increment: 2.5 };

/** Builds a last performance: target, planned sets, and results as [load, value] pairs. */
function perf(target: Target, plannedSets: number, results: [number | null, number][], firstTime = false, setValues?: number[]) {
  const sessionExercise: SessionExercise = { exerciseId: 'ex', plannedSets, restSec: 90, target, firstTime, ...(setValues ? { setValues } : {}) };
  const sets: SetLog[] = results.map(([load, value], idx) => ({
    id: `s${idx}`,
    sessionId: 'sess',
    exerciseId: 'ex',
    idx,
    startedAt: idx * 100,
    endedAt: idx * 100 + 30,
    load,
    value,
    restBeforeSec: idx ? 60 : null,
  }));
  return { sessionExercise, sets };
}

const t = (load: number | null, value: number) => ({ load, value });
/** [load, targets of the sets] */
const next = (ex: Ex, p: ReturnType<typeof perf> | null, plannedSets?: number) => {
  const r = nextTarget(ex, p, plannedSets);
  expect(r.value).toBe(r.setValues[0]);
  return [r.load, r.setValues];
};
const at40 = (...reps: number[]) => reps.map((r) => [40, r] as [number, number]);

describe('§13 acceptance table (8–12, +2.5 kg, 3 sets, 40 kg)', () => {
  it.each([
    [[10, 9, 8], [40, [11, 10, 9]]],
    [[9, 9, 8], [40, [10, 10, 9]]],
    [[8, 8, 7], [40, [9, 9, 8]]],
    [[12, 12, 11], [40, [12, 12, 12]]],
    [[14, 12, 10], [40, [12, 12, 11]]],
    [[12, 12, 12], [42.5, [8, 8, 8]]],
    [[7, 6, 5], [40, [8, 8, 8]]],
  ])('results %j → %j', (reps, expected) => {
    expect(next(weight812, perf(t(40, 9), 3, at40(...reps)))).toEqual(expected);
  });
});

describe('first time', () => {
  it('no history → user enters load, target = lower limit', () => {
    expect(nextTarget(weight812, null, 3)).toEqual({ load: null, value: 8, setValues: [8, 8, 8], firstTime: true });
  });

  it('no history with a starting load → pre-filled', () => {
    expect(nextTarget({ ...weight812, startLoad: 20 }, null, 2)).toEqual({ load: 20, value: 8, setValues: [8, 8], firstTime: true });
  });

  it('after the first workout: the load used', () => {
    expect(next(weight812, perf(t(null, 8), 3, [[30, 8], [30, 9], [30, 7]], true))).toEqual([30, [9, 10, 8]]);
    expect(next(weight812, perf(t(null, 8), 3, [[30, 6], [30, 5], [30, 5]], true))).toEqual([30, [8, 8, 8]]);
    expect(next(weight812, perf(t(null, 8), 3, [[30, 9], [35, 7], [35, 6]], true))).toEqual([30, [10, 8, 8]]);
  });
});

describe('load increase', () => {
  it('fewer sets than planned → no increase; the missing set keeps its target', () => {
    expect(next(weight812, perf(t(40, 12), 3, at40(12, 12), false, [12, 12, 10]))).toEqual([40, [12, 12, 10]]);
    expect(next(weight812, perf(t(40, 12), 3, at40(12, 12)))).toEqual([40, [12, 12, 12]]); // saved before targets per set
  });

  it('extra sets are ignored', () => {
    expect(next(weight812, perf(t(40, 12), 3, at40(12, 12, 12, 9)))).toEqual([42.5, [8, 8, 8]]);
    expect(next(weight812, perf(t(40, 9), 3, at40(9, 8, 8, 12)))).toEqual([40, [10, 9, 9]]);
  });

  it('avoids float drift', () => {
    expect(next({ ...weight812, increment: 0.1 }, perf(t(40.2, 12), 1, [[40.2, 12]]))).toEqual([40.3, [8]]);
  });
});

describe('number of sets changed in the plan', () => {
  it('a new set copies the one before it; a removed one is left out', () => {
    const p = perf(t(40, 9), 3, at40(10, 9, 8));
    expect(next(weight812, p, 5)).toEqual([40, [11, 10, 9, 9, 9]]);
    expect(next(weight812, p, 2)).toEqual([40, [11, 10]]);
    expect(next(weight812, perf(t(40, 12), 2, at40(12, 12)), 3)).toEqual([42.5, [8, 8, 8]]);
  });
});

describe('different loads: the sets even out', () => {
  it('2 of 3 sets reached the heavier load → the third one goes there too', () => {
    expect(next(weight812, perf(t(40, 10), 3, [[40, 12], [42.5, 9], [42.5, 8]]))).toEqual([42.5, [8, 10, 9]]);
  });

  it('1 of 3 → stays at the lighter one; the heavier set keeps at least its target', () => {
    expect(next(weight812, perf(t(40, 10), 3, [[40, 11], [40, 10], [42.5, 8]]))).toEqual([40, [12, 11, 10]]);
  });

  it('one lighter set does not lower the load of the others', () => {
    expect(next(weight812, perf(t(40, 10), 3, [[40, 10], [40, 9], [37.5, 10]]))).toEqual([40, [11, 10, 8]]);
  });

  it('half of the sets is enough; three different loads → the middle one', () => {
    expect(next(weight812, perf(t(40, 8), 2, [[40, 10], [42.5, 8]]))).toEqual([42.5, [8, 9]]);
    expect(next(weight812, perf(t(40, 8), 3, [[40, 10], [42.5, 9], [45, 8]]))).toEqual([42.5, [8, 10, 9]]);
  });

  it('too heavy (no set ≥ lower) → the previous load and targets', () => {
    expect(next(weight812, perf(t(40, 11), 3, [[50, 6], [50, 5], [50, 5]], false, [11, 10, 9]))).toEqual([40, [11, 10, 9]]);
  });

  it('increase: only when no set was lighter', () => {
    expect(next(weight812, perf(t(40, 12), 3, [[37.5, 12], [40, 12], [40, 12]]))).toEqual([40, [8, 12, 12]]);
    expect(next(weight812, perf(t(40, 12), 3, [[42.5, 12], [40, 12], [40, 12]]))).toEqual([42.5, [8, 8, 8]]);
    expect(next(weight812, perf(t(40, 10), 3, [[35, 12], [35, 12], [35, 12]]))).toEqual([37.5, [8, 8, 8]]);
  });
});

describe('assisted: less assistance is harder', () => {
  const assisted: Ex = { type: 'assisted', lower: 5, upper: 8, increment: 5 };

  it.each([
    ['decreases by the step', 30, 25, 5],
    ['never goes below 0', 3, 0, 5],
    ['at 0 stays at upper', 0, 0, 8],
  ])('all at upper: %s', (_, from, load, value) => {
    expect(next(assisted, perf(t(from, 8), 3, [[from, 8], [from, 8], [from, 8]]))).toEqual([load, [value, value, value]]);
  });

  it('reps, and evening out towards less assistance', () => {
    expect(next(assisted, perf(t(30, 6), 3, [[30, 6], [30, 6], [30, 5]]))).toEqual([30, [7, 7, 6]]);
    expect(next(assisted, perf(t(30, 6), 3, [[30, 7], [25, 6], [25, 5]]))).toEqual([25, [5, 7, 6]]);
  });
});

describe('time: +5 s, down to full 5 s', () => {
  const time: Ex = { type: 'time', lower: 30, upper: 45, increment: 2 };

  it('first time without load → 0 kg, lower limit', () => {
    expect(nextTarget(time, null)).toEqual({ load: 0, value: 30, setValues: [30], firstTime: true });
  });

  it('measured seconds, capped at upper', () => {
    expect(next(time, perf(t(0, 30), 4, [[0, 32], [0, 30], [0, 34], [0, 43]]))).toEqual([0, [35, 35, 35, 45]]);
  });

  it('at upper: without load stays, with load → load + step', () => {
    expect(next(time, perf(t(0, 45), 2, [[0, 45], [0, 50]]))).toEqual([0, [45, 45]]);
    expect(next(time, perf(t(4, 45), 2, [[4, 45], [4, 46]]))).toEqual([6, [30, 30]]);
  });
});

describe('bodyweight', () => {
  const bw: Ex = { type: 'bodyweight', lower: 10, upper: 15, increment: 2.5 };

  it('without load: +1 rep up to the upper limit, further after the limit is raised', () => {
    expect(next(bw, perf(t(0, 10), 2, [[null, 12], [0, 11]]))).toEqual([0, [13, 12]]);
    const p = perf(t(0, 15), 2, [[0, 15], [0, 15]]);
    expect(next(bw, p)).toEqual([0, [15, 15]]);
    expect(next({ ...bw, upper: 20 }, p)).toEqual([0, [16, 16]]);
  });

  it('after adding load, behaves like a weighted exercise', () => {
    expect(next(bw, perf(t(0, 15), 2, [[5, 11], [5, 10]]))).toEqual([5, [12, 11]]);
    expect(next(bw, perf(t(5, 15), 2, [[5, 15], [5, 15]]))).toEqual([7.5, [10, 10]]);
  });
});

describe('targets during the workout', () => {
  const se = { target: t(40, 11), setValues: [11, 10, 9] };
  const during = (done: { load: number | null; value: number }[], chosen: number | null = null) =>
    targetDuringWorkout(weight812, se, done, done.length, chosen);

  it('each set has its own; extra sets the last one; older workouts one for all', () => {
    expect([0, 1, 2, 3].map((i) => targetOfSet(se, i).value)).toEqual([11, 10, 9, 9]);
    expect(targetOfSet({ target: t(40, 9) }, 2)).toEqual(t(40, 9));
    expect(during([t(40, 12)])).toEqual(t(40, 10));
  });

  it('a new load: harder → lower limit, easier → the same reps', () => {
    expect(during([], 42.5)).toEqual(t(42.5, 8));
    expect(during([], 37.5)).toEqual(t(37.5, 11));
    expect(targetDuringWorkout({ ...weight812, type: 'assisted' }, se, [], 0, 35)).toEqual(t(35, 8));
  });

  it('next sets show what was done with that load, within the limits', () => {
    expect(during([t(42.5, 9)])).toEqual(t(42.5, 9));
    expect(during([t(42.5, 6)])).toEqual(t(42.5, 8));
    expect(during([t(37.5, 15)])).toEqual(t(37.5, 12));
    expect(during([t(42.5, 9)], 40)).toEqual(t(40, 10)); // back to the planned load
  });

  it('first time: no load to show until one is used', () => {
    const first = { target: t(null, 8), setValues: [8, 8] };
    expect(targetDuringWorkout(weight812, first, [], 0, null)).toEqual(t(null, 8));
    expect(targetDuringWorkout(weight812, first, [t(30, 10)], 1, null)).toEqual(t(30, 10));
  });
});
