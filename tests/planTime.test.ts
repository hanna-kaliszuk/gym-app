import { expect, it } from 'vitest';
import type { Session } from '../src/core/db/types';
import { planTime } from '../src/core/domain/planTime';

const MIN = 60_000;
const done = (n: number, minutes: number, more: Partial<Session> = {}): Session => ({
  id: `s${n}`, planId: 'p', planName: 'P', inQueue: true, queueWeekday: 0, status: 'done', endedEarly: false,
  startedAt: n * 10_000 * MIN, endedAt: (n * 10_000 + minutes) * MIN, exercises: [], ...more,
});

it('one hour until there is a full workout of this plan', () => {
  expect(planTime('p', [])).toEqual({ minutes: null, workouts: 0 });
  const others = [done(1, 20, { planId: 'x' }), done(2, 10, { endedEarly: true }), done(3, 5, { status: 'active' })];
  expect(planTime('p', others)).toEqual({ minutes: null, workouts: 0 });
});

it('the middle of the last 5 workouts, to 5 minutes; one forgotten workout does not matter', () => {
  expect(planTime('p', [done(1, 43)])).toEqual({ minutes: 45, workouts: 1 });
  expect(planTime('p', [done(1, 40), done(2, 50)])).toEqual({ minutes: 45, workouts: 2 });
  // The oldest (200) is outside the last 5; 600 = left running for hours.
  const list = [done(1, 200), done(2, 50), done(3, 52), done(4, 600), done(5, 55), done(6, 48)];
  expect(planTime('p', list)).toEqual({ minutes: 50, workouts: 5 });
});

it('pauses are left out', () => {
  const s = done(1, 90);
  expect(planTime('p', [{ ...s, pauses: [{ from: s.startedAt, to: s.startedAt + 30 * MIN }] }]).minutes).toBe(60);
});
