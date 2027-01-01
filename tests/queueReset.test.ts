import { describe, expect, it } from 'vitest';
import type { Plan, Session, Weekday } from '../src/core';
import { dayAhead } from '../src/core/domain/dayAhead';
import { nextInQueue, plansFromNext, queueReset, type QueueReset } from '../src/core/domain/queue';

// Week of Mon 2027-01-04 … Sun 2027-01-10 (local time).
const MON = 4, TUE = 5, WED = 6, THU = 7, SUN = 10;
const day = (d: number, h = 18) => new Date(2027, 0, d, h);

const plan = (id: string, weekdays: Weekday[], createdAt = 0): Plan => ({ id, name: id, weekdays, items: [], createdAt });
const A = plan('A', [1]), B = plan('B', [3]), C = plan('C', [6]); // Tue, Thu, Sun
const plans = [C, A, B];

/** A finished workout; `turn` = the weekday of its turn, null = out of the queue. */
const done = (planId: string, turn: Weekday | null, at: Date): Session => ({
  id: `${planId}${at.getTime()}`, planId, planName: planId, inQueue: turn !== null, queueWeekday: turn, status: 'done', startedAt: at.getTime(), exercises: [],
});
const next = (all: Plan[], sessions: Session[], reset: QueueReset | null) => {
  const turn = nextInQueue(all, sessions, reset);
  return turn && `${turn.plan.id}${turn.weekday}`;
};
const lastSunday = done('C', 6, day(3)); // so A is next

describe('what a reset sets', () => {
  it('the plan of the nearest training day, so a missed one is left out', () => {
    expect(next(plans, [lastSunday], null)).toBe('A1');
    const reset = queueReset(plans, [lastSunday], day(WED));
    expect(reset).toMatchObject({ planId: 'B', weekday: 3 });
    expect(next(plans, [lastSunday], reset)).toBe('B3');
  });

  it('today counts, unless there was a workout today (also one out of the queue)', () => {
    expect(queueReset(plans, [], day(THU))).toMatchObject({ planId: 'B' });
    expect(queueReset(plans, [done('A', 1, day(THU, 9))], day(THU))).toMatchObject({ planId: 'C' });
    expect(queueReset(plans, [done('A', null, day(THU, 9))], day(THU))).toMatchObject({ planId: 'C' });
  });

  it('goes around the week, also with one training day', () => {
    expect(queueReset([A, B], [], day(SUN))).toMatchObject({ planId: 'A', weekday: 1 });
    expect(queueReset([A], [done('A', 1, day(TUE, 9))], day(TUE))).toMatchObject({ planId: 'A', weekday: 1 });
  });

  it('several plans of one day: the first one in the queue', () => {
    expect(queueReset([plan('New', [3], 5), plan('Old', [3], 1), A], [], day(WED))).toMatchObject({ planId: 'Old' });
  });

  it('a plan on two days: the turn of the nearest one', () => {
    const P = plan('P', [1, 3]);
    const reset = queueReset([P, C], [lastSunday], day(WED));
    expect(reset).toMatchObject({ planId: 'P', weekday: 3 });
    expect(next([P, C], [lastSunday], null)).toBe('P1');
    expect(next([P, C], [lastSunday, done('P', 3, day(THU))], reset)).toBe('C6');
  });

  it('nothing without training days', () => {
    expect(queueReset([], [], day(WED))).toBeNull();
    expect(queueReset([plan('X', [])], [], day(WED))).toBeNull();
  });
});

describe('after a reset', () => {
  const reset = queueReset(plans, [lastSunday], day(WED))!; // B is next

  it('later workouts move the queue as always', () => {
    expect(next(plans, [lastSunday, done('B', 3, day(THU))], reset)).toBe('C6');
    expect(next(plans, [lastSunday, done('A', null, day(THU))], reset)).toBe('B3');
    expect(next(plans, [lastSunday, { ...done('B', 3, day(THU)), status: 'active' }], reset)).toBe('B3');
  });

  it('a workout added to a day before it does not', () => {
    expect(next(plans, [lastSunday, done('A', 1, day(TUE, 12))], reset)).toBe('B3');
  });

  it('a workout of that day added later does, although it is saved with the time of noon', () => {
    const evening = queueReset(plans, [], day(THU, 20));
    expect(next(plans, [done('B', 3, day(THU, 12))], evening)).toBe('C6');
  });

  it('what was done that day before it does not', () => {
    const morning = done('A', 1, day(THU, 9));
    expect(next(plans, [morning], queueReset(plans, [morning], day(THU)))).toBe('C6');
  });

  it('its plan is deleted or archived: the nearest turn from that day on', () => {
    expect(next([A, C], [], reset)).toBe('C6');
    expect(next([A], [], reset)).toBe('A1');
    expect(next([A, plan('New', [3]), C], [], reset)).toBe('New3');
    expect(next([plan('X', [])], [], reset)).toBeNull();
  });

  it('its plan has other days: its nearest turn from that day on', () => {
    expect(next([A, plan('B', [0, 4]), C], [], reset)).toBe('B4');
    expect(next([A, plan('B', [0]), C], [], reset)).toBe('B0');
    expect(next([A, plan('B', []), C], [], reset)).toBe('C6');
  });

  it('the order of plans to start and the days ahead begin with the same plan', () => {
    expect(plansFromNext(plans, [lastSunday], reset).map((p) => p.id)).toEqual(['B', 'C', 'A']);
    const ahead = (d: number) => dayAhead(day(d), plans, [lastSunday], [], day(WED), reset).plans;
    expect(ahead(THU)).toMatchObject([{ plan: { id: 'B' }, movedFrom: null }]);
    expect(ahead(SUN)).toMatchObject([{ plan: { id: 'C' }, movedFrom: null }]);
  });

  it('agrees with the calendar on every day of the week', () => {
    for (let d = MON; d <= SUN; d++) {
      const now = day(d);
      const own = queueReset(plans, [lastSunday], now);
      for (let a = d; a < d + 7; a++)
        for (const p of dayAhead(day(a), plans, [lastSunday], [], now, own).plans) expect(p.movedFrom).toBeNull();
    }
  });
});
