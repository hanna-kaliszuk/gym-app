import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Session } from '../src/core';
import { createBackup, parseBackup, restoreBackup } from '../src/core/backup/backup';
import { GymDB } from '../src/core/db/db';
import { archivePlan, createPlan, savePlan } from '../src/core/db/plans';
import { rememberGoal, savedGoals } from '../src/core/db/weekGoals';
import { addDays, startOfWeek } from '../src/core/domain/dates';
import { goalOfWeek, goalProgress, withGoal, type GoalChange } from '../src/core/domain/weekGoals';

const now = new Date(2026, 11, 30, 12); // Wednesday, week from 28 December
const monday = (weeksAgo: number) => addDays(startOfWeek(now), -7 * weeksAgo);

/** `counts[i]` workouts in the week i weeks ago. */
function workouts(counts: number[], from = now) {
  const sessions = counts.flatMap((n, ago) =>
    Array.from({ length: n }, (_, i): Session => ({
      id: `${ago}-${i}`,
      planId: null,
      planName: 'A',
      inQueue: false,
      queueWeekday: null,
      status: 'done',
      startedAt: addDays(startOfWeek(from), -7 * ago + (i % 7)).getTime() + 3_600_000,
      exercises: [],
    })),
  );
  return [sessions, sessions.map((s) => ({ sessionId: s.id }))] as const;
}
const streak = (counts: number[], changes: GoalChange[] = [], goal = 3) => goalProgress(...workouts(counts), changes, goal, now).streak;

describe('the goal of each week', () => {
  it('earlier weeks get the first known goal, later ones the goal they had', () => {
    const changes = withGoal(withGoal([], 3, monday(5)), 4, monday(2));
    expect(changes).toEqual([{ from: null, goal: 3 }, { from: '2026-12-14', goal: 4 }]);
    expect([9, 3, 2, 1, 0].map((ago) => goalOfWeek(changes, monday(ago), 1))).toEqual([3, 3, 4, 4, 4]);
    expect(goalOfWeek([], monday(3), 2)).toBe(2);
  });

  it('nothing is saved before there are training days; later a goal of 0 is', () => {
    expect(withGoal([], 0, monday(5))).toEqual([]);
    expect(withGoal(withGoal([], 3, monday(5)), 0, now).at(-1)).toEqual({ from: '2026-12-28', goal: 0 });
  });

  it('only the last goal of a week counts; back to the old one leaves no trace', () => {
    const first = withGoal([], 3, monday(5));
    expect(withGoal(first, 3, now)).toBe(first);
    const twice = withGoal(withGoal(first, 5, now), 4, now);
    expect(twice).toEqual([{ from: null, goal: 3 }, { from: '2026-12-28', goal: 4 }]);
    expect(withGoal(twice, 3, now)).toEqual(first);
  });
});

describe('streak', () => {
  it('counts weeks in a row; the present week adds to it, but does not break it', () => {
    expect(streak([1, 3, 3, 4, 2, 3])).toBe(3);
    expect(streak([3, 3, 3, 4, 2, 3])).toBe(4);
    expect(streak([1, 2, 3])).toBe(0);
    expect(streak([3, 0, 3])).toBe(1);
    expect(streak([])).toBe(0);
  });

  it('every week is measured with its own goal', () => {
    const changes = [{ from: null, goal: 2 }, { from: '2026-12-21', goal: 4 }]; // last week
    expect(streak([0, 4, 2, 2, 1], changes, 4)).toBe(3);
    expect(streak([0, 3, 2, 2], changes, 4)).toBe(0);
  });

  it('a week without training days neither adds nor breaks', () => {
    const changes = [{ from: null, goal: 2 }, { from: '2026-12-14', goal: 0 }, { from: '2026-12-21', goal: 2 }];
    expect(streak([0, 2, 0, 2, 2], changes, 2)).toBe(3);
    expect(goalProgress(...workouts([2]), [], 0, now)).toMatchObject({ goal: 0, met: false, streak: 0, done: 2 });
  });

  it('goes on over New Year, while the weeks of the year start again', () => {
    const later = new Date(2027, 0, 13); // second week of 2027
    const p = goalProgress(...workouts([3, 3, 3, 3], later), [], 3, later);
    expect(p.streak).toBe(4);
    expect(p.year).toHaveLength(52);
    expect(p.year[0]!.weekStart).toEqual(new Date(2027, 0, 4));
    expect(p.year.map((w) => w.met).lastIndexOf(true)).toBe(1);
    expect(p.year.filter((w) => w.met)).toHaveLength(2);
  });

  it('a week at the turn of the years belongs to the year with most of its days', () => {
    const p = goalProgress(...workouts([3]), [], 3, new Date(2027, 0, 2)); // still the week of 28 December
    expect(p.year).toHaveLength(53);
    expect(p.year[0]!.weekStart).toEqual(new Date(2025, 11, 29));
    expect(p.year[52]).toEqual({ weekStart: new Date(2026, 11, 28), met: true });
  });
});

describe('saving the goal', () => {
  it('follows the plans, and survives a backup; an old backup without goals still works', async () => {
    const db = new GymDB('week-goals');
    const plan = await createPlan(db, 'A');
    await savePlan(db, plan.id, { ...plan, weekdays: [0, 2, 4] });
    await rememberGoal(db, monday(3));
    await savePlan(db, plan.id, { ...plan, weekdays: [0, 2] });
    await rememberGoal(db, now);
    const goals = [{ from: null, goal: 3 }, { from: '2026-12-28', goal: 2 }];
    expect(await savedGoals(db)).toEqual(goals);

    const backup = parseBackup(await createBackup(db), db.verno);
    await db.settings.clear();
    await restoreBackup(db, backup);
    expect(await savedGoals(db)).toEqual(goals);

    backup.tables.settings = [];
    await restoreBackup(db, backup);
    expect(await savedGoals(db)).toEqual([]);
    await archivePlan(db, plan.id);
    await rememberGoal(db, now);
    expect(await savedGoals(db)).toEqual([]); // archived plans have no training days, so there is no goal yet
    await db.delete();
  });
});
