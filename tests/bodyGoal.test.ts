import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createBackup, parseBackup, restoreBackup } from '../src/core/backup/backup';
import { saveDay } from '../src/core/db/body';
import * as store from '../src/core/db/bodyGoal';
import { GymDB } from '../src/core/db/db';
import type { Measurement } from '../src/core/db/types';
import { changeSince, endDatePassed, finishedView, goalLevel, goalNews, goalPercent, goalView, paceLevel, reachedOn, type BodyGoal, type FinishedBodyGoal } from '../src/core/domain/bodyGoal';
import { reminderDelay, reminderState } from '../src/core/domain/bodyReminders';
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

  it('late from the day after the end date, unless reached, also by a measurement after that date', () => {
    const at = (today: string, now: number, day = '2026-12-20') => {
      const { late, reached } = goalView(goal({ endDate: TODAY }), series([day, now]), 3, today)!;
      return { late, reached };
    };
    expect(at(TODAY, 80)).toEqual({ late: false, reached: false });
    expect(at('2026-12-30', 80)).toEqual({ late: true, reached: false });
    expect(at('2027-03-30', 80)).toEqual({ late: true, reached: false }); // until it is ended or extended
    for (const now of [85, 90]) expect(at('2026-12-30', now, '2026-12-30')).toEqual({ late: false, reached: true });
    expect(goalView(goal({ endDate: TODAY }), [], 3, '2026-12-30')).toMatchObject({ late: true, now: null, left: { value: 25 } }); // never measured
  });

  it('the end date has passed from the day after it, also for a goal that is reached or not complete', () => {
    expect(['2026-12-28', TODAY, '2026-12-30'].map((today) => endDatePassed({ endDate: TODAY }, today))).toEqual([false, false, true]);
    expect(endDatePassed({ endDate: null }, TODAY)).toBe(false);
  });

  it('the last day and the whole way', () => {
    const at = (today: string, now: number, over: Partial<BodyGoal> = {}) => goalView(goal({ endDate: TODAY, ...over }), series(['2026-12-20', now]), 3, today)!;
    expect(['2026-12-28', TODAY, '2026-12-30'].map((d) => at(d, 77)).map((v) => [v.lastDay, v.late])).toEqual([[false, false], [true, false], [false, true]]);
    expect(at(TODAY, 85).lastDay).toBe(false); // reached
    expect(at(TODAY, 77, { endDate: null }).lastDay).toBe(false);
    expect(at(TODAY, 77)).toMatchObject({ way: 25, left: { value: 8 } });
    expect(at(TODAY, 66.2, { start: 70.1, target: 62 }).way).toBe(8.1); // down, without 8.099999999999994
    // Ended on its last day: nothing is left to do that day
    expect(finishedView({ ...goal({ endDate: TODAY }), finishedOn: TODAY, reached: false }, series(['2026-12-20', 77]), 3)).toMatchObject({ lastDay: false, late: false });
  });

  it('a finished goal does not change with later measurements', () => {
    const done: FinishedBodyGoal = { ...goal(), finishedOn: '2026-12-29', reached: true };
    expect(finishedView(done, series(['2026-12-20', 85], ['2027-01-10', 70]), 3)).toMatchObject({ now: 85, percent: 100, reached: true });
  });
});

describe('what "Dziś" says about the goal', () => {
  const news = (today: string, over: Partial<BodyGoal>, ...values: [string, number][]) => {
    const g = goal(over);
    return goalNews(g, goalView(g, series(...values), 3, today)!, series(...values), today);
  };
  const ended = (today: string, over: Partial<FinishedBodyGoal>, ...values: [string, number][]) => {
    const g: FinishedBodyGoal = { ...goal(), finishedOn: '2026-12-29', reached: true, ...over };
    return goalNews(g, finishedView(g, series(...values), 3)!, series(...values), today);
  };
  const days = (from: string, count: number) => Array.from({ length: count }, (_, i) => daysLater(from, i));
  const due = { endDate: '2026-12-29' };
  const down = { start: 65, target: 60 };

  it('the last day, then 3 days after the end date', () => {
    const expected = [null, 'lastDay', 'late', 'late', 'late', null];
    expect(days('2026-12-28', 6).map((d) => news(d, due, ['2026-12-20', 80]))).toEqual(expected);
    expect(days('2026-12-28', 6).map((d) => news(d, { ...due, ...down }, ['2026-12-20', 62]))).toEqual(expected);
    expect(news('2026-12-29', due)).toBe('lastDay'); // nothing measured yet
  });

  it('a new end date or ending the goal takes it away', () => {
    expect(news('2026-12-31', due, ['2026-12-20', 80])).toBe('late');
    expect(news('2026-12-31', { endDate: '2027-03-01' }, ['2026-12-20', 80])).toBeNull();
    expect(ended('2026-12-30', { ...due, finishedOn: '2026-12-30', reached: false }, ['2026-12-20', 80])).toBeNull();
    // Ended on the last day itself
    expect(ended('2026-12-29', { ...due, reached: false }, ['2026-12-20', 80])).toBeNull();
  });

  it('reached: that day and the two after, up and down, exactly or past the target', () => {
    const expected = ['reached', 'reached', 'reached', null];
    for (const value of [85, 90]) expect(days('2026-12-27', 4).map((d) => news(d, {}, ['2026-12-01', 80], ['2026-12-27', value]))).toEqual(expected);
    for (const value of [60, 58]) expect(days('2026-12-27', 4).map((d) => news(d, down, ['2026-12-01', 62], ['2026-12-27', value]))).toEqual(expected);
  });

  it('without an end date only that it is reached', () => {
    expect(news(TODAY, { endDate: null }, ['2026-12-20', 80])).toBeNull();
    expect(news(TODAY, { endDate: null }, ['2026-12-28', 85])).toBe('reached');
    expect(news(TODAY, { endDate: null, startDate: null }, ['2026-12-28', 85])).toBe('reached');
  });

  it('reached on the last day or after it: no longer late', () => {
    expect(news('2026-12-29', due, ['2026-12-29', 85])).toBe('reached');
    expect(news('2026-12-31', due, ['2026-12-31', 85])).toBe('reached');
    // Reached long before the end date: nothing to say on that day
    expect(news('2026-12-29', due, ['2026-12-01', 85])).toBeNull();
  });

  it('the day it was reached does not move with the next measurements', () => {
    const view = { start: 60, target: 85, startDate: null };
    expect(reachedOn(view, series(['2026-12-01', 80], ['2026-12-10', 85], ['2026-12-28', 86]))).toBe('2026-12-10');
    expect(news(TODAY, {}, ['2026-12-10', 85], ['2026-12-28', 86])).toBeNull();
    // Lost and reached again: the second time counts
    expect(reachedOn(view, series(['2026-12-01', 85], ['2026-12-10', 84], ['2026-12-28', 86]))).toBe('2026-12-28');
    expect(reachedOn(view, series(['2026-12-28', 84]))).toBeNull();
    expect(reachedOn(view, [])).toBeNull();
    // From before the start date nothing counts
    expect(reachedOn({ ...view, startDate: '2026-12-05' }, series(['2026-12-01', 85], ['2026-12-28', 86]))).toBe('2026-12-28');
  });

  it('a corrected measurement takes it back, or moves the day', () => {
    expect(news(TODAY, {}, ['2026-12-28', 85])).toBe('reached');
    expect(news(TODAY, {}, ['2026-12-28', 58])).toBeNull();
    expect(news(TODAY, due, ['2026-12-28', 58])).toBe('lastDay');
    expect(news(TODAY, {}, ['2026-12-20', 85], ['2026-12-28', 86])).toBeNull();
    expect(news(TODAY, {}, ['2026-12-20', 80], ['2026-12-28', 86])).toBe('reached');
  });

  it('ended: still from the day it was reached, whatever is measured later', () => {
    // Reached on the 27th, ended on the 29th
    expect(days('2026-12-29', 2).map((d) => ended(d, {}, ['2026-12-27', 85]))).toEqual(['reached', null]);
    expect(ended('2026-12-29', {}, ['2026-12-20', 85])).toBeNull(); // ended long after
    expect(ended('2026-12-30', {}, ['2026-12-29', 85], ['2026-12-30', 80])).toBe('reached');
    expect(ended('2026-12-30', {}, ['2026-12-29', 80])).toBeNull(); // the measurement was corrected after the end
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
    expect(at(TODAY, { endDate: TODAY }, ...values)).toMatchObject({ late: false, lastDay: true, left: { days: 0 }, pace: { value: 2, part: null, level: null } });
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

  it('how late: from one term to the next, then from the beginning', () => {
    const late = (weeks: 1 | 2 | 4, days: number) => reminderDelay(reminderState(weeks, daysLater(TODAY, -weeks * 7 - days), TODAY));
    expect(late(2, -1)).toBeNull(); // tomorrow
    expect(late(2, 0)).toEqual({ days: 0, share: 0 });
    expect(late(2, 3)).toEqual({ days: 3, share: 3 / 13 });
    expect(late(2, 13)).toEqual({ days: 13, share: 1 });
    expect(late(2, 14)).toEqual({ days: 0, share: 0 });
    expect(late(2, 15)).toEqual({ days: 1, share: 1 / 13 });
    expect(late(4, 27)).toEqual({ days: 27, share: 1 });
    expect(late(1, 6)).toEqual({ days: 6, share: 1 });
    expect(late(1, 7)).toEqual({ days: 0, share: 0 });
    expect(reminderDelay(reminderState(null, '2026-01-01', TODAY))).toBeNull();
    expect(reminderDelay(reminderState(2, null, TODAY))).toBeNull();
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
    await saveDay(db, '2026-12-01', { thigh: 60 });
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
    await saveDay(db, '2026-12-20', { thigh: 68 });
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

  it('every ended goal stays in the archive, the latest first', async () => {
    await set();
    await store.finishGoal(db, '2026-12-27');
    await set();
    await store.finishGoal(db, TODAY);
    await set(); // followed now: not in the archive
    const past = await store.pastBodyGoals(db);
    expect(past.map((g) => g.finishedOn)).toEqual([TODAY, '2026-12-27']);
    expect(new Set(past.map((g) => g.id)).size).toBe(2);
  });

  it('the goal ended before there was an archive is in it, also once the next goal is set', async () => {
    const old: FinishedBodyGoal = { ...goal(), finishedOn: '2026-12-01', reached: true };
    await db.settings.put({ key: store.LAST_GOAL_KEY, value: old });
    const [kept, ...others] = await store.pastBodyGoals(db);
    expect([kept, others]).toEqual([{ ...old, id: 'thigh 2026-12-01' }, []]);
    // From an old backup too
    const other = new GymDB(`goal-last-${n}`);
    await restoreBackup(other, parseBackup(await createBackup(db), db.verno));
    expect(await store.pastBodyGoals(other)).toEqual([kept]);
    await other.delete();
    await set();
    expect(await store.lastBodyGoal(db)).toBeNull();
    expect(await store.pastBodyGoals(db)).toEqual([kept]);
    await store.finishGoal(db, TODAY);
    expect((await store.pastBodyGoals(db)).map((g) => g.finishedOn)).toEqual([TODAY, '2026-12-01']);
  });

  it('deleted from the archive: the last one is gone from „Cel” too, the others and the measurements stay', async () => {
    await db.settings.put({ key: store.LAST_GOAL_KEY, value: { ...goal(), finishedOn: '2026-12-01', reached: true } });
    await set();
    await store.finishGoal(db, TODAY);
    const [latest, old] = await store.pastBodyGoals(db);
    await store.deletePastGoal(db, old!.id);
    expect([await store.pastBodyGoals(db), (await store.lastBodyGoal(db))?.id]).toEqual([[latest], latest!.id]);
    await store.deletePastGoal(db, latest!.id);
    expect([await store.pastBodyGoals(db), await store.lastBodyGoal(db), await db.measurements.count()]).toEqual([[], null, 1]);
    // An old one, without an id, as the last one
    await db.settings.put({ key: store.LAST_GOAL_KEY, value: { ...goal(), finishedOn: '2026-12-01', reached: true } });
    await store.deletePastGoal(db, 'thigh 2026-12-01');
    expect([await store.pastBodyGoals(db), await store.lastBodyGoal(db)]).toEqual([[], null]);
  });

  it('without a start date the chart of an ended goal keeps its period', async () => {
    await saveDay(db, '2026-07-10', { thigh: 55 });
    await set();
    await store.changeGoal(db, { startDate: null }, TODAY);
    await store.finishGoal(db, TODAY);
    await store.chooseBodyMonths(db, 12);
    const [past] = await store.pastBodyGoals(db);
    expect(finishedView(past!, await store.seriesOf(db, 'thigh'), 12)!.from).toBe('2026-09-29');
  });

  it('deleted: no goal, the measurements stay', async () => {
    await set();
    await store.deleteGoal(db);
    expect([await store.bodyGoal(db), await store.lastBodyGoal(db), await db.measurements.count()]).toEqual([null, null, 1]);
  });

  it('a goal put off in an older version counts like any other, and ends without those marks', async () => {
    const old = { ...goal({ target: 85, endDate: '2026-12-20' }), reachedSeen: true, lateSeen: true };
    await db.settings.put({ key: store.GOAL_KEY, value: old });
    await saveDay(db, TODAY, { thigh: 80 });
    const view = async () => goalView((await store.bodyGoal(db))!, await store.seriesOf(db, 'thigh'), 3, TODAY);
    expect(await view()).toMatchObject({ late: true, reached: false });
    await saveDay(db, TODAY, { thigh: 85 });
    expect(await view()).toMatchObject({ late: false, reached: true });
    await saveDay(db, TODAY, { thigh: 80 }); // a mistake corrected
    expect(await view()).toMatchObject({ late: true, reached: false });
    // An old backup with these marks still comes back whole
    const other = new GymDB(`goal-old-${n}`);
    await restoreBackup(other, parseBackup(await createBackup(db), db.verno));
    expect(await store.bodyGoal(other)).toEqual(old);
    await other.delete();
    await store.finishGoal(db, TODAY);
    expect(await store.lastBodyGoal(db)).toEqual({ ...goal({ target: 85, endDate: '2026-12-20' }), id: expect.any(String), finishedOn: TODAY, reached: false, months: 3 });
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
    const all = async (d: GymDB) => [await store.bodyGoal(d), await store.lastBodyGoal(d), await store.pastBodyGoals(d), await store.bodyMonths(d), await store.bodyReminders(d)];
    const other = new GymDB(`goal-restored-${n}`);
    await restoreBackup(other, parseBackup(await createBackup(db), db.verno));
    expect(await all(other)).toEqual(await all(db));
    await other.delete();
  });
});
