import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createBackup, parseBackup, restoreBackup } from '../src/core/backup/backup';
import { archiveMetric, createMetric, deleteMeasurement, saveMeasurement } from '../src/core/db/body';
import * as store from '../src/core/db/bodyGoal';
import { GymDB } from '../src/core/db/db';
import type { Measurement } from '../src/core/db/types';
import { changeSince, finishedView, goalLevel, goalPercent, goalQuestion, goalView, isGoalNews, paceLevel, type BodyGoal, type FinishedBodyGoal } from '../src/core/domain/bodyGoal';
import { reminderState } from '../src/core/domain/bodyReminders';
import { daysBetween, daysLater } from '../src/core/domain/dates';

const TODAY = '2026-12-29';
const series = (...values: [string, number][]): Measurement[] =>
  values.map(([date, value]) => ({ id: `thigh|${date}`, metricId: 'thigh', date, value }));
const goal = (over: Partial<BodyGoal> = {}): BodyGoal => ({ metricId: 'thigh', start: 60, target: 85, startDate: '2026-07-06', endDate: '2027-07-05', ...over });

describe('progress of a goal', () => {
  it('up and down, whole percent, never below 0', () => {
    expect(goalPercent(60, 85, 68)).toBe(32);
    expect(goalPercent(65, 60, 62.4)).toBe(52);
    expect(goalPercent(60, 85, 58)).toBe(0); // the wrong way
    expect(goalPercent(65, 60, 67)).toBe(0);
    expect(goalPercent(0.1, 1.1, 0.39)).toBe(29); // 28.999999999999996
  });

  it('100% only when it is reached, also when passed', () => {
    expect(goalPercent(60, 85, 84.99)).toBe(99);
    expect(goalPercent(60, 85, 85)).toBe(100);
    expect(goalPercent(60, 85, 90)).toBe(100);
    expect(goalPercent(65, 60, 59)).toBe(100);
  });

  it('with dates: from the start date to the end date, the change from the start', () => {
    const v = goalView(goal(), series(['2026-05-01', 59], ['2026-08-01', 62], ['2026-12-20', 68]), 3, TODAY)!;
    expect(v).toMatchObject({ now: 68, percent: 32, reached: false, late: false, from: '2026-07-06', to: '2027-07-05' });
    expect(v.change).toEqual({ value: 8, since: '2026-07-06' });
    expect(v.points).toEqual([
      { date: '2026-07-06', value: 60 },
      { date: '2026-08-01', value: 62 },
      { date: '2026-12-20', value: 68 },
    ]);
  });

  it('without dates: the chosen period back from today', () => {
    const v = goalView(goal({ startDate: null, endDate: null }), series(['2026-07-06', 60], ['2026-10-15', 65], ['2026-12-20', 68]), 3, TODAY)!;
    expect(v).toMatchObject({ from: '2026-09-29', to: TODAY, change: { value: 8, since: '2026-09-29' } });
    expect(v.points).toHaveLength(2);
  });

  it('nothing to show until there is a target and a start; the first measurement can be the start', () => {
    expect(goalView(goal({ target: null }), series(['2026-12-20', 68]), 3, TODAY)).toBeNull();
    expect(goalView(goal({ start: null }), [], 3, TODAY)).toBeNull();
    expect(goalView(goal({ start: null, startDate: null }), series(['2026-12-01', 60], ['2026-12-20', 70]), 3, TODAY)).toMatchObject({ start: 60, percent: 40 });
    expect(goalView(goal(), [], 3, TODAY)).toMatchObject({ now: null, percent: 0, change: null });
  });

  it('late from the day after the end date, unless reached; each question once', () => {
    const at = (today: string, now = 80, over: Partial<BodyGoal> = {}) => {
      const g = goal({ endDate: '2026-12-29', ...over });
      return goalQuestion(g, goalView(g, series(['2026-12-20', now]), 3, today));
    };
    expect(at('2026-12-29')).toBeNull();
    expect(at('2026-12-30')).toBe('late');
    expect(at('2026-12-30', 80, { lateSeen: true })).toBeNull();
    expect(at('2026-12-30', 85)).toBe('reached');
    expect(at('2026-12-30', 85, { reachedSeen: true })).toBeNull();
  });

  it('a finished goal does not change with later measurements; "Dziś" tells about it for 3 days', () => {
    const done: FinishedBodyGoal = { ...goal(), finishedOn: '2026-12-29', reached: true };
    expect(finishedView(done, series(['2026-12-20', 85], ['2027-01-10', 70]), 3)).toMatchObject({ now: 85, percent: 100, reached: true });
    expect(['2026-12-29', '2026-12-31', '2027-01-01'].map((d) => isGoalNews(done, d))).toEqual([true, true, false]);
    expect(isGoalNews({ ...done, reached: false }, '2026-12-29')).toBe(false);
  });
});

describe('what is left, and the pace', () => {
  const at = (today: string, over: Partial<BodyGoal>, ...values: [string, number][]) => goalView(goal(over), series(...values), 3, today)!;

  it('levels of the goal and of the pace', () => {
    expect([0, 24, 25, 49, 50, 74, 75, 100].map(goalLevel)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
    expect([0, 0.49, 0.5, 0.79, 0.8, 0.94, 0.95, 1].map(paceLevel)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
  });

  it('as in the mockup: 109 days and 8 cm left, 2 cm a month is 91% of what is needed', () => {
    const v = at('2027-03-18', {}, ['2026-10-04', 66], ['2026-12-18', 71], ['2027-03-18', 77]);
    expect(v).toMatchObject({ percent: 68, level: 3, left: { days: 109, value: 8 }, pace: { value: 2, part: 0.91, level: 3 } });
  });

  it('down: towards the target is above 0, away from it below', () => {
    const down = { start: 65, target: 60 };
    expect(at(TODAY, down, ['2026-09-29', 65], [TODAY, 62])).toMatchObject({ left: { value: 2 }, pace: { value: 1, part: 1, level: 4 } });
    expect(at(TODAY, down, ['2026-09-29', 64], [TODAY, 67])).toMatchObject({ percent: 0, level: 1, left: { value: 7 }, pace: { value: -1, part: 0, level: 1 } });
    expect(Object.is(at(TODAY, down, ['2026-09-29', 64], [TODAY, 64]).pace.value, 0)).toBe(true); // not -0
  });

  it('the pace by the real time between values, from 14 days on, and only a fresh one', () => {
    const pace = (over: Partial<BodyGoal>, ...values: [string, number][]) => at(TODAY, over, ...values).pace.value;
    const undated = { startDate: null };
    expect(pace(undated, ['2026-11-29', 60], [TODAY, 62])).toBe(2); // a month
    expect(pace(undated, ['2026-06-29', 60], [TODAY, 66])).toBe(1); // half a year without a value between
    expect(pace(undated, ['2026-12-16', 60], [TODAY, 62])).toBeNull(); // 13 days
    expect(pace(undated, ['2026-12-15', 60], [TODAY, 62])).not.toBeNull();
    expect(pace(undated, [TODAY, 62])).toBeNull();
    expect(pace(undated)).toBeNull();
    expect(pace(undated, ['2026-06-01', 60], ['2026-08-01', 66])).toBeNull(); // nothing in the last 3 months
    // From before the start date nothing counts; the start itself does.
    expect(pace({ startDate: '2026-11-29' }, ['2026-10-01', 40], [TODAY, 62])).toBe(2);
    expect(pace({ startDate: '2026-12-20' }, ['2026-10-01', 40], [TODAY, 62])).toBeNull();
  });

  it('no pace yet: from which day a measurement gives it', () => {
    const from = (over: Partial<BodyGoal>, ...values: [string, number][]) => at(TODAY, over, ...values).pace.from;
    const undated = { startDate: null };
    expect(from(undated)).toBeNull(); // nothing to count from
    expect(from(undated, ['2026-12-20', 60])).toBe('2027-01-03');
    expect(from(undated, ['2026-12-20', 60], [TODAY, 61])).toBe('2027-01-03'); // still from the first one
    expect(from(undated, ['2026-06-01', 60])).toBe(TODAY); // old: any new one
    expect(from({ startDate: '2026-12-25' })).toBe('2027-01-08'); // from the start itself
    expect(from(undated, ['2026-11-29', 60], [TODAY, 62])).toBeNull(); // there is a pace
    // And that day it is really there.
    expect(at('2027-01-03', undated, ['2026-12-20', 60], ['2027-01-03', 61]).pace.value).not.toBeNull();
    expect(at('2027-01-02', undated, ['2026-12-20', 60], ['2027-01-02', 61]).pace.value).toBeNull();
  });

  it('reached, late, without an end date, on the last day', () => {
    const values: [string, number][] = [['2026-09-29', 70], [TODAY, 76]];
    expect(at(TODAY, { target: 75 }, ...values)).toMatchObject({ left: { days: 188, value: 0 }, pace: { part: 1, level: 4 } });
    expect(at(TODAY, { target: 75, endDate: '2026-12-01' }, ...values)).toMatchObject({ late: false, left: { days: null, value: 0 } });
    expect(at(TODAY, { endDate: '2026-12-17' }, ...values)).toMatchObject({ late: true, left: { days: 12, value: 9 }, pace: { value: 2, part: null, level: null } });
    expect(at(TODAY, { endDate: null }, ...values)).toMatchObject({ left: { days: null, value: 9 }, pace: { value: 2, part: null, level: null } });
    expect(at(TODAY, { endDate: TODAY }, ...values)).toMatchObject({ late: false, left: { days: 0 }, pace: { level: 1 } });
    expect(at(TODAY, {})).toMatchObject({ left: { value: 25 }, pace: { value: null, part: null } }); // not measured yet
  });
});

it('change since a day: from the value then, or the first one after', () => {
  const s = series(['2026-10-01', 74], ['2026-11-01', 73.1], ['2026-12-20', 71.3]);
  expect(changeSince(s, '2026-10-15')).toEqual({ value: -2.7, since: '2026-10-15' });
  expect(changeSince(s, '2026-09-01')).toEqual({ value: -2.7, since: '2026-10-01' });
  expect(changeSince(s, '2026-12-25')).toBeNull();
  expect(changeSince(s.slice(0, 1), '2026-09-01')).toBeNull();
  expect(changeSince([], '2026-09-01')).toBeNull();
});

describe('reminders', () => {
  it('counted from the last entry', () => {
    expect(reminderState(2, '2026-12-21', TODAY)).toEqual({ weeks: 2, next: '2027-01-04', daysLeft: 6, due: false });
    expect(reminderState(1, '2026-12-22', TODAY)).toMatchObject({ daysLeft: 0, due: true });
    expect(reminderState(1, '2026-12-01', TODAY)).toMatchObject({ daysLeft: -21, due: true });
  });

  it('not when turned off or before the first entry', () => {
    for (const r of [reminderState(null, '2026-01-01', TODAY), reminderState(2, null, TODAY)]) expect(r).toMatchObject({ next: null, due: false });
  });

  it('days also over a change of clocks and a leap day', () => {
    expect(daysLater('2027-03-20', 14)).toBe('2027-04-03');
    expect(daysLater('2028-02-28', 1)).toBe('2028-02-29');
    expect(daysBetween('2027-03-20', '2027-04-03')).toBe(14);
  });
});

describe('the goal in the database', () => {
  let db: GymDB;
  let n = 0;
  beforeEach(async () => {
    db = new GymDB(`goal-${n++}`);
    await saveMeasurement(db, 'thigh', '2026-12-01', 60);
  });
  afterEach(() => db.delete());

  const set = async () => {
    await store.chooseGoalMetric(db, 'thigh');
    await store.changeGoal(db, { target: 85 }, TODAY);
  };

  it('the start is the last measurement and can be corrected; another measurement begins anew', async () => {
    await set();
    expect(await store.bodyGoal(db)).toEqual({ metricId: 'thigh', start: 60, target: 85, startDate: null, endDate: null });
    await store.changeGoal(db, { start: 58, endDate: '2027-07-05' }, TODAY);
    await store.chooseGoalMetric(db, 'thigh'); // the same: nothing is lost
    expect(await store.bodyGoal(db)).toMatchObject({ start: 58, target: 85, endDate: '2027-07-05' });
    await store.chooseGoalMetric(db, 'waist');
    expect(await store.bodyGoal(db)).toEqual({ metricId: 'waist', start: null, target: null, startDate: null, endDate: null });
  });

  it('refuses wrong values and dates, and then saves nothing', async () => {
    await expect(store.changeGoal(db, { target: 85 }, TODAY)).rejects.toThrow('Najpierw wybierz pomiar');
    await expect(store.chooseGoalMetric(db, 'chest')).rejects.toThrow('Nie ma takiego pomiaru');
    await set();
    const before = await store.bodyGoal(db);
    const same = 'Wartość docelowa musi różnić się od początkowej';
    for (const [wrong, message] of [
      [{ target: 60 }, same],
      [{ start: 85 }, same],
      [{ target: 0 }, 'Wartość musi być większa od 0'],
      [{ start: NaN }, 'Wartość musi być większa od 0'],
      [{ startDate: '2026-12-30' }, 'Data startu nie może być z przyszłości'],
      [{ startDate: 'x' }, 'Zła data'],
      [{ endDate: TODAY }, 'Data realizacji celu musi dotyczyć przyszłości'],
    ] as const)
      await expect(store.changeGoal(db, wrong, TODAY), JSON.stringify(wrong)).rejects.toThrow(message);
    expect(await store.bodyGoal(db)).toEqual(before);
    await store.changeGoal(db, { startDate: TODAY }, TODAY);
    await store.changeGoal(db, { startDate: null }, TODAY); // "Bez daty"
    expect((await store.bodyGoal(db))?.startDate).toBeNull();
  });

  it('proposes the measurement from the start date, only when it differs from the start', async () => {
    await saveMeasurement(db, 'thigh', '2026-12-20', 68);
    await store.chooseGoalMetric(db, 'thigh');
    expect(await store.goalStartThen(db)).toBeNull(); // no date
    const at = async (startDate: string) => {
      await store.changeGoal(db, { startDate }, TODAY);
      return (await store.goalStartThen(db))?.value ?? null;
    };
    expect(await at('2026-12-10')).toBe(60);
    expect(await at('2026-11-01')).toBe(60); // the first one after
    expect(await at('2026-12-20')).toBeNull(); // 68, as the start
    await store.changeGoal(db, { target: 60 }, TODAY);
    expect(await at('2026-12-10')).toBeNull(); // the target itself cannot be the start
    await store.chooseGoalMetric(db, 'waist'); // never measured
    expect(await at('2026-12-10')).toBeNull();
  });

  it('ended: kept as the last goal until the next one is set', async () => {
    await expect(store.finishGoal(db, TODAY)).rejects.toThrow('Nie ma celu');
    await set();
    await store.finishGoal(db, TODAY);
    expect(await store.bodyGoal(db)).toBeNull();
    expect(await store.lastBodyGoal(db)).toMatchObject({ target: 85, finishedOn: TODAY, reached: false });
    await store.chooseGoalMetric(db, 'thigh');
    expect(await store.lastBodyGoal(db)).not.toBeNull(); // not set yet
    await store.changeGoal(db, { target: 70 }, TODAY);
    expect(await store.lastBodyGoal(db)).toBeNull();
  });

  it('deleted: no goal, the measurements stay', async () => {
    await set();
    await store.deleteGoal(db);
    expect([await store.bodyGoal(db), await store.lastBodyGoal(db), await db.measurements.count()]).toEqual([null, null, 1]);
  });

  it('"Jeszcze nie" after a mistake: once it is corrected, reaching the goal asks again', async () => {
    await set();
    await saveMeasurement(db, 'thigh', TODAY, 860);
    await store.putOffGoalQuestion(db, 'reached');
    await saveMeasurement(db, 'waist', TODAY, 70);
    expect((await store.bodyGoal(db))?.reachedSeen).toBe(true);
    await saveMeasurement(db, 'thigh', TODAY, 68);
    expect((await store.bodyGoal(db))?.reachedSeen).toBeUndefined();
    await saveMeasurement(db, 'thigh', TODAY, 85);
    await store.putOffGoalQuestion(db, 'reached');
    await deleteMeasurement(db, `thigh|${TODAY}`);
    expect((await store.bodyGoal(db))?.reachedSeen).toBeUndefined();
  });

  it('a new end date asks again when it passes', async () => {
    await set();
    await store.putOffGoalQuestion(db, 'late');
    await store.changeGoal(db, { endDate: '2027-07-05' }, TODAY);
    expect((await store.bodyGoal(db))?.lateSeen).toBeUndefined();
  });

  it('the measurement of the goal cannot be taken off the list', async () => {
    const own = await createMetric(db, 'Łydka');
    await store.chooseGoalMetric(db, own.id);
    await expect(archiveMetric(db, own.id)).rejects.toThrow('jest Twoim celem');
    await store.deleteGoal(db);
    await archiveMetric(db, own.id);
  });

  it('reminders and the period: defaults, then what was chosen', async () => {
    expect(await store.bodyReminders(db)).toEqual({ measurements: 2, photos: 4 });
    await store.chooseReminders(db, { photos: null });
    expect(await store.bodyReminders(db)).toEqual({ measurements: 2, photos: null });
    expect(await store.bodyMonths(db)).toBe(3);
    await store.chooseBodyMonths(db, 12);
    expect(await store.bodyMonths(db)).toBe(12);
  });

  it('everything is in a backup', async () => {
    await set();
    await store.finishGoal(db, TODAY);
    await store.chooseGoalMetric(db, 'thigh');
    await store.chooseBodyMonths(db, 6);
    await store.chooseReminders(db, { measurements: 1 });
    const all = async (d: GymDB) => [await store.bodyGoal(d), await store.lastBodyGoal(d), await store.bodyMonths(d), await store.bodyReminders(d)];
    const other = new GymDB(`goal-restored-${n}`);
    await restoreBackup(other, parseBackup(await createBackup(db), db.verno));
    expect(await all(other)).toEqual(await all(db));
    await other.delete();
  });
});
