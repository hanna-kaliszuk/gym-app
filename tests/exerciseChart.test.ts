import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { ExerciseType } from '../src/core';
import { createBackup, parseBackup, restoreBackup } from '../src/core/backup/backup';
import { calendarMonths, chartChoice, chooseCalendarMonths, chooseChart } from '../src/core/db/chartChoice';
import { GymDB } from '../src/core/db/db';
import { chartExercise, chartExercises, exerciseChart, setRanges, type ChartMonths } from '../src/core/domain/exerciseChart';

const now = new Date(2026, 11, 28, 18);

/** One workout: its day and its sets as [load, value]. */
type Workout = [Date, ...[number | null, number][]];

function chart(type: ExerciseType, workouts: Workout[], months: ChartMonths = 3) {
  const sessions = workouts.map(([date], i) => ({ id: `s${i}`, status: 'done' as const, startedAt: date.getTime() }));
  const sets = workouts.flatMap(([date, ...list], i) =>
    list.map(([load, value], n) => ({ id: `${i}-${n}`, sessionId: `s${i}`, load, value, endedAt: date.getTime() + n })),
  );
  return exerciseChart(type, sets, sessions, months, now);
}
const oct = (d: number) => new Date(2026, 9, d, 18);
const values = (c: ReturnType<typeof chart>) => c.points.map((p) => p.value);

describe('what a point shows', () => {
  it('the load of most sets; the smaller one when two are equally often', () => {
    const c = chart('weight', [
      [oct(1), [50, 8], [55, 6], [50, 7]],
      [oct(8), [55, 8], [50, 10]],
      [oct(15), [45, 10], [50, 8], [55, 6], [55, 5]],
      [oct(22), [57.5, 5]],
    ]);
    expect(c.metric).toBe('load');
    expect(values(c)).toEqual([50, 50, 55, 57.5]);
    expect(c.last).toBe(57.5);
  });

  it('the assistance of most sets, the longest time, the most repetitions', () => {
    expect(values(chart('assisted', [[oct(1), [30, 8], [30, 7], [25, 6]]]))).toEqual([30]);
    expect(values(chart('time', [[oct(1), [null, 40], [null, 55], [null, 30]]]))).toEqual([55]);
    const reps = chart('bodyweight', [[oct(1), [0, 12], [null, 15]]]);
    expect([reps.metric, values(reps)]).toEqual(['reps', [15]]);
  });

  it('a bodyweight exercise is measured by load once any was added', () => {
    const c = chart('bodyweight', [[oct(1), [null, 15]], [oct(8), [5, 10]]]);
    expect([c.metric, values(c)]).toEqual(['load', [0, 5]]);
    expect(c.change).toEqual({ percent: null, is: 'better' }); // no percent of zero
  });

  it('its sets in the order they were done, a line for each; both sides of a one-sided exercise in one', () => {
    const at = oct(1).getTime();
    const set = (n: number, value: number, side?: 'L' | 'P') => ({ id: `${n}`, sessionId: 's', load: 20, value, endedAt: at + n, ...(side && { side }) });
    const lines = (...sets: ReturnType<typeof set>[]) =>
      exerciseChart('weight', sets, [{ id: 's', status: 'done', startedAt: at }], 3, now).points[0]!.lines.map((l) => l.map((s) => s.value));
    expect(lines(set(2, 9), set(1, 10), set(3, 9))).toEqual([[10], [9], [9]]);
    expect(lines(set(1, 11, 'L'), set(2, 10, 'P'), set(3, 9, 'L'), set(4, 8, 'P'))).toEqual([[11, 10], [9, 8]]);
    // One side was left out, or the sides were not written down yet
    expect(lines(set(1, 11, 'L'), set(2, 10, 'L'), set(3, 9, 'P'), set(4, 8, 'P'))).toEqual([[11], [10, 9], [8]]);
    expect(lines(set(1, 11), set(2, 10, 'P'))).toEqual([[11], [10]]);
  });

  it('a workout in progress is not on it', () => {
    const c = exerciseChart(
      'weight',
      [{ id: 'a', sessionId: 's', load: 50, value: 8, endedAt: 1 }],
      [{ id: 's', status: 'active', startedAt: oct(1).getTime() }],
      3,
      now,
    );
    expect(c).toMatchObject({ workouts: 0, last: null, points: [], change: null });
  });
});

describe('a workout in short', () => {
  it('sets, and the range of results and loads', () => {
    expect(setRanges([{ load: 45, value: 12 }, { load: 50, value: 8 }, { load: 47.5, value: 10 }])).toEqual({ sets: 3, values: [8, 12], loads: [45, 50] });
    expect(setRanges([{ load: null, value: 40 }, { load: 0, value: 40 }])).toEqual({ sets: 2, values: [40, 40], loads: null });
  });
});

describe('period', () => {
  const list: Workout[] = [
    [new Date(2025, 11, 27, 18), [30, 8]],
    [new Date(2025, 11, 28, 0, 5), [35, 8]],
    [new Date(2026, 5, 28, 18), [40, 8]],
    [new Date(2026, 8, 27, 23, 59), [45, 8]],
    [new Date(2026, 8, 28, 0, 0), [50, 8]],
    [new Date(2026, 11, 28, 17), [55, 8]],
  ];
  it.each<[ChartMonths, number[]]>([
    [1, [55]],
    [3, [50, 55]],
    [6, [40, 45, 50, 55]],
    [12, [35, 40, 45, 50, 55]],
  ])('the last %i months, with the first day', (months, expected) => {
    expect(values(chart('weight', list, months))).toEqual(expected);
  });

  it('starts on the last day of a shorter month', () => {
    expect(exerciseChart('weight', [], [], 3, new Date(2026, 4, 31)).start).toEqual(new Date(2026, 1, 28));
  });

  it('the last result is known also when it is older than the period', () => {
    const c = chart('weight', list.slice(0, 3));
    expect(c).toMatchObject({ workouts: 3, last: 40, points: [], change: null });
  });
});

describe('change', () => {
  const change = (type: ExerciseType, from: number, to: number) =>
    chart(type, [[oct(1), [from, 8]], [oct(8), [99, 1]], [oct(15), [to, 8]]].map((w) => w as Workout)).change;

  it('from the first workout of the period to the last one', () => {
    expect(change('weight', 50, 57.5)).toEqual({ percent: 15, is: 'better' });
    expect(change('weight', 57.5, 52.5)).toEqual({ percent: -9, is: 'worse' });
    expect(change('weight', 50, 50)).toEqual({ percent: 0, is: 'same' });
  });

  it('less assistance is better', () => {
    expect(change('assisted', 30, 20)).toEqual({ percent: -33, is: 'better' });
    expect(change('assisted', 20, 25)).toEqual({ percent: 25, is: 'worse' });
  });

  it('a very small change is not 0%', () => {
    expect(change('weight', 400, 401)).toEqual({ percent: 1, is: 'better' });
    expect(change('weight', 401, 400)).toEqual({ percent: -1, is: 'worse' });
  });

  it('none with one workout', () => {
    expect(chart('weight', [[oct(1), [50, 8]]])).toMatchObject({ workouts: 1, last: 50, change: null });
  });
});

describe('break', () => {
  it('is more than three weeks, counted in days, also over the change of time', () => {
    const c = chart('weight', [
      [new Date(2026, 9, 5, 20), [50, 8]],
      [new Date(2026, 9, 26, 21), [50, 8]], // 21 days
      [new Date(2026, 10, 17, 7), [50, 8]], // 22 days, though less than 22 × 24 h
    ]);
    expect(c.points.map((p) => p.afterBreak)).toEqual([false, false, true]);
  });
});

describe('which exercise', () => {
  const exercises = ['often', 'last', 'once', 'never', 'old'].map((id) => ({ id, name: id, archived: id === 'old' }));
  const done = (id: string, startedAt: number) => ({ id, status: 'done' as const, startedAt });
  const sessions = [done('s1', 1), done('s2', 2), done('s3', 3), { id: 'now', status: 'active' as const, startedAt: 4 }];
  const sets = (list: [string, string][]) => list.map(([exerciseId, sessionId]) => ({ exerciseId, sessionId }));
  const all = sets([
    ['often', 's1'], ['often', 's2'],
    ['last', 's2'], ['last', 's3'],
    ['once', 's1'], ['once', 's1'], ['once', 's1'], ['once', 'now'], // many sets, but one finished workout
    ['old', 's1'], ['old', 's2'], ['old', 's3'],
  ]);

  it('until one is chosen: done in the most workouts, then done last; never an archived one', () => {
    expect(chartExercise(null, exercises, all, sessions)?.id).toBe('last');
    expect(chartExercise(null, exercises, sets([['often', 's1'], ['often', 's2'], ['last', 's3']]), sessions)?.id).toBe('often');
    expect(chartExercise(null, exercises, [], sessions)).toBeNull();
  });

  it('to choose from: the number of finished workouts, those without any at the end', () => {
    expect(chartExercises(exercises, all, sessions).map((x) => [x.exercise.id, x.workouts])).toEqual([['last', 2], ['often', 2], ['once', 1], ['never', 0]]);
  });

  it('the chosen one, also without workouts; archived or deleted, it gives way', () => {
    expect(chartExercise('never', exercises, all, sessions)?.id).toBe('never');
    expect(chartExercise('old', exercises, all, sessions)?.id).toBe('last');
    expect(chartExercise('deleted', exercises, all, sessions)?.id).toBe('last');
  });

  it('is saved with the period, each on its own, and is part of a backup', async () => {
    const db = new GymDB('chart-choice');
    expect(await chartChoice(db)).toEqual({ months: 3, exerciseId: null });
    expect(await calendarMonths(db)).toBe(3);
    await chooseCalendarMonths(db, 1);
    await chooseChart(db, { months: 6 });
    await chooseChart(db, { exerciseId: 'e1' });
    const saved = { months: 6, exerciseId: 'e1' };
    expect(await chartChoice(db)).toEqual(saved);
    const copy = parseBackup(await createBackup(db), db.verno);
    await db.settings.clear();
    await restoreBackup(db, copy);
    expect(await chartChoice(db)).toEqual(saved);
    expect(await calendarMonths(db)).toBe(1);
    await db.delete();
  });
});
