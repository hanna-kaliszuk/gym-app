import { describe, expect, it } from 'vitest';
import type { Exercise, SessionExercise, SetLog, Target } from '../src/core/db/types';
import { nextTarget } from '../src/core/domain/progression';

type Ex = Pick<Exercise, 'type' | 'lower' | 'upper' | 'increment' | 'startLoad'>;

const weight812: Ex = { type: 'weight', lower: 8, upper: 12, increment: 2.5 };

/** Builds a last performance: target, planned sets, and results as [load, value] pairs. */
function perf(target: Target, plannedSets: number, results: [number | null, number][], firstTime = false) {
  const sessionExercise: SessionExercise = { exerciseId: 'ex', plannedSets, restSec: 90, target, firstTime };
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
const next = (ex: Ex, p: ReturnType<typeof perf> | null) => {
  const r = nextTarget(ex, p);
  return { load: r.load, value: r.value };
};

describe('§13 acceptance table (8–12, +2.5 kg, 3 sets, 40 kg)', () => {
  it.each([
    [9, [9, 9, 8], t(40, 10)],
    [9, [8, 8, 7], t(40, 9)],
    [12, [12, 12, 11], t(40, 12)],
    [12, [12, 12, 12], t(42.5, 8)],
  ])('target %i, results %j → %j', (target, reps, expected) => {
    const p = perf(t(40, target), 3, reps.map((r) => [40, r] as [number, number]));
    expect(next(weight812, p)).toEqual(expected);
  });
});

describe('rule 1–2: first time', () => {
  it('no history → user enters load, target = lower limit', () => {
    expect(nextTarget(weight812, null)).toEqual({ load: null, value: 8, firstTime: true });
  });

  it('no history with a starting load → pre-filled', () => {
    expect(nextTarget({ ...weight812, startLoad: 20 }, null)).toEqual({ load: 20, value: 8, firstTime: true });
  });

  it('first workout: a set at ≥ lower limit succeeds', () => {
    const p = perf(t(null, 8), 3, [[30, 8], [30, 9], [30, 7]], true);
    expect(next(weight812, p)).toEqual(t(30, 10));
  });

  it('first workout with no set at the lower limit → same load, lower limit', () => {
    const p = perf(t(null, 8), 3, [[30, 6], [30, 5], [30, 5]], true);
    expect(next(weight812, p)).toEqual(t(30, 8));
  });
});

describe('rule 3: last successful set + 1, capped at upper', () => {
  it('uses the last successful set in order of execution, not the best one', () => {
    const p = perf(t(40, 9), 3, [[40, 11], [40, 10], [40, 9]]);
    expect(next(weight812, p)).toEqual(t(40, 10));
  });

  it('caps at the upper limit', () => {
    const p = perf(t(40, 11), 3, [[40, 14], [40, 11], [40, 10]]);
    expect(next(weight812, p)).toEqual(t(40, 12));
  });
});

describe('rule 5: increase only when all planned sets reach the upper limit', () => {
  it('fewer sets than planned → no increase', () => {
    const p = perf(t(40, 12), 3, [[40, 12], [40, 12]]);
    expect(next(weight812, p)).toEqual(t(40, 12));
  });

  it('extra sets beyond the plan are ignored (decision 4A)', () => {
    const p = perf(t(40, 12), 3, [[40, 12], [40, 12], [40, 12], [40, 9]]);
    expect(next(weight812, p)).toEqual(t(42.5, 8));
  });

  it('an extra set does not count as the last successful set', () => {
    const p = perf(t(40, 9), 3, [[40, 9], [40, 8], [40, 8], [40, 12]]);
    expect(next(weight812, p)).toEqual(t(40, 10));
  });

  it('avoids float drift', () => {
    const ex = { ...weight812, increment: 0.1 };
    const p = perf(t(40.2, 12), 1, [[40.2, 12]]);
    expect(next(ex, p).load).toBe(40.3);
  });
});

describe('rule 6: a load other than proposed', () => {
  it('heavier load, ≥ lower → success, new base', () => {
    const p = perf(t(40, 10), 3, [[45, 8], [45, 8], [45, 7]]);
    expect(next(weight812, p)).toEqual(t(45, 9));
  });

  it('lighter load, all at upper → increase from the new base', () => {
    const p = perf(t(40, 10), 3, [[35, 12], [35, 12], [35, 12]]);
    expect(next(weight812, p)).toEqual(t(37.5, 8));
  });

  it('changed load and no set ≥ lower → back to the previous target (decision 3)', () => {
    const p = perf(t(40, 10), 3, [[50, 6], [50, 5], [50, 5]]);
    expect(next(weight812, p)).toEqual(t(40, 10));
  });

  it('mixed loads: base = last set load, only sets at that load count (decision 2)', () => {
    // Proposed 40×10; first set at 40, then switched to 42.5 for the rest.
    const p = perf(t(40, 10), 3, [[40, 12], [42.5, 9], [42.5, 8]]);
    expect(next(weight812, p)).toEqual(t(42.5, 9));
  });

  it('mixed loads: no increase even if the sets at base hit the upper limit', () => {
    const p = perf(t(40, 12), 3, [[37.5, 12], [40, 12], [40, 12]]);
    expect(next(weight812, p)).toEqual(t(40, 12));
  });
});

describe('rule 4: no successful set → target and load unchanged', () => {
  it('keeps the target', () => {
    const p = perf(t(40, 11), 3, [[40, 10], [40, 9], [40, 9]]);
    expect(next(weight812, p)).toEqual(t(40, 11));
  });
});

describe('rule 7: assisted', () => {
  const assisted: Ex = { type: 'assisted', lower: 5, upper: 8, increment: 5 };

  it('all at upper → assistance decreases by the step', () => {
    const p = perf(t(30, 8), 3, [[30, 8], [30, 8], [30, 8]]);
    expect(next(assisted, p)).toEqual(t(25, 5));
  });

  it('assistance never goes below 0', () => {
    const p = perf(t(3, 8), 3, [[3, 8], [3, 8], [3, 8]]);
    expect(next(assisted, p)).toEqual(t(0, 5));
  });

  it('at 0 assistance and upper limit → stays at upper', () => {
    const p = perf(t(0, 8), 3, [[0, 8], [0, 8], [0, 8]]);
    expect(next(assisted, p)).toEqual(t(0, 8));
  });

  it('normal rep progression', () => {
    const p = perf(t(30, 6), 3, [[30, 6], [30, 6], [30, 5]]);
    expect(next(assisted, p)).toEqual(t(30, 7));
  });
});

describe('rule 8: time (+5 s)', () => {
  const time: Ex = { type: 'time', lower: 30, upper: 45, increment: 2 };

  it('first time without load → 0 kg, lower limit', () => {
    expect(nextTarget(time, null)).toEqual({ load: 0, value: 30, firstTime: true });
  });

  it('+5 s from the last successful set', () => {
    const p = perf(t(0, 30), 2, [[0, 32], [0, 30]]);
    expect(next(time, p)).toEqual(t(0, 35));
  });

  it('capped at upper', () => {
    const p = perf(t(0, 40), 2, [[0, 43], [0, 42]]);
    expect(next(time, p)).toEqual(t(0, 45));
  });

  it('without load, at upper → stays at upper (decision 5)', () => {
    const p = perf(t(0, 45), 2, [[0, 45], [0, 50]]);
    expect(next(time, p)).toEqual(t(0, 45));
  });

  it('with added load, at upper → load + step, back to lower', () => {
    const p = perf(t(4, 45), 2, [[4, 45], [4, 46]]);
    expect(next(time, p)).toEqual(t(6, 30));
  });
});

describe('rule 9: bodyweight', () => {
  const bw: Ex = { type: 'bodyweight', lower: 10, upper: 15, increment: 2.5 };

  it('+1 rep without load', () => {
    const p = perf(t(0, 10), 2, [[0, 12], [0, 11]]);
    expect(next(bw, p)).toEqual(t(0, 12));
  });

  it('at upper without load → target stays at the upper limit', () => {
    const p = perf(t(0, 15), 2, [[0, 15], [0, 15]]);
    expect(next(bw, p)).toEqual(t(0, 15));
  });

  it('after the user raises the limit, progression continues', () => {
    const p = perf(t(0, 15), 2, [[0, 15], [0, 15]]);
    expect(next({ ...bw, upper: 20 }, p)).toEqual(t(0, 16));
  });

  it('after adding load, behaves like a weighted exercise', () => {
    const added = perf(t(0, 15), 2, [[5, 11], [5, 10]]);
    expect(next(bw, added)).toEqual(t(5, 11));
    const atUpper = perf(t(5, 15), 2, [[5, 15], [5, 15]]);
    expect(next(bw, atUpper)).toEqual(t(7.5, 10));
  });

  it('null load is treated as 0', () => {
    const p = perf(t(0, 10), 2, [[null, 11], [null, 10]]);
    expect(next(bw, p)).toEqual(t(0, 11));
  });
});
