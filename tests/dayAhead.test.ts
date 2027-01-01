import { describe, expect, it } from 'vitest';
import type { Activity, Plan, Session, Weekday } from '../src/core/db/types';
import { dayAhead } from '../src/core/domain/dayAhead';
import { nextInQueue, nextTrainingDate } from '../src/core/domain/queue';
import { dateKey } from '../src/core/domain/dates';

// Week of Mon 2027-01-04 … Sun 2027-01-10 (local time).
const day = (d: number, h = 12) => new Date(2027, 0, d, h);
const [MON, TUE, WED, THU, FRI, SUN] = [4, 5, 6, 7, 8, 10];

const plan = (id: string, weekdays: Weekday[], createdAt = 0): Plan => ({ id, name: id, weekdays, items: [], createdAt });
const done = (planId: string, d: number, queueWeekday: Weekday | null): Session => ({
  id: `${planId}${d}`,
  planId,
  planName: planId,
  inQueue: queueWeekday !== null,
  queueWeekday,
  status: 'done',
  startedAt: day(d, 9).getTime(),
  endedAt: day(d, 10).getTime(),
  exercises: [],
});

const plans = [plan('C', [4]), plan('A', [0]), plan('B', [2])];
/** "B<2": plan B, moved from Wednesday (2). */
const shown = (date: number, sessions: Session[], now: number, all = plans) =>
  dayAhead(day(date), all, sessions, [], day(now)).plans.map((p) => p.plan.id + (p.movedFrom === null ? '' : `<${p.movedFrom}`));

describe('what is planned for a day ahead', () => {
  it('without a missed workout every plan is on its own day', () => {
    const s = [done('A', MON, 0)];
    expect(shown(WED, s, TUE)).toEqual(['B']);
    expect(shown(THU, s, TUE)).toEqual([]);
    expect(shown(FRI, s, TUE)).toEqual(['C']);
    expect(shown(MON + 7, s, TUE)).toEqual(['A']);
  });

  it('a missed Monday moves all the later ones', () => {
    const s = [done('C', FRI - 7, 4)];
    expect(shown(WED, s, TUE)).toEqual(['A<0']);
    expect(shown(FRI, s, TUE)).toEqual(['B<2']);
    expect(shown(MON + 7, s, TUE)).toEqual(['C<4']);
  });

  it("today's workout still to do takes its turn; a done one, also out of the queue, settles today", () => {
    const s = [done('A', MON, 0)];
    expect(shown(FRI, s, WED)).toEqual(['C']);
    expect(shown(FRI, [...s, done('B', WED, 2)], WED)).toEqual(['C']);
    expect(shown(FRI, [...s, done('X', WED, null)], WED)).toEqual(['B<2']);
  });

  it('two plans on one day take two turns', () => {
    const all = [plan('A', [0], 1), plan('A2', [0], 2), plan('B', [2])];
    expect(shown(MON + 7, [done('B', WED, 2)], FRI, all)).toEqual(['A', 'A2']);
    expect(shown(WED, [], MON, all)).toEqual(['B']);
    // Only the first one was done: the other one waits for the next training day
    expect(shown(WED, [done('A', MON, 0)], MON, all)).toEqual(['A2<0']);
  });

  it('the nearest training day agrees with „Następny”', () => {
    const all = [plan('A', [0, 3], 1), plan('A2', [0], 2), plan('B', [2]), plan('free', [])];
    for (const s of [[], [done('A', MON, 0)], [done('A2', MON, 0)], [done('B', TUE, 2)]])
      for (let now = TUE; now <= SUN; now++) {
        const nearest = nextTrainingDate(all, s, day(now))!;
        if (dateKey(nearest) === dateKey(day(now))) continue;
        expect(dayAhead(nearest, all, s, [], day(now)).plans[0]!.plan.id).toBe(nextInQueue(all, s)!.plan.id);
      }
  });

  it('nothing without plans with a day, nor for a day that is over', () => {
    expect(shown(WED, [], TUE, [])).toEqual([]);
    expect(shown(WED, [], TUE, [plan('free', [])])).toEqual([]);
    expect(shown(MON, [], TUE)).toEqual([]);
  });

  it('activities of that weekday, by name, without archived ones', () => {
    const a = (id: string, name: string, weekdays: Weekday[], more: Partial<Activity> = {}): Activity => ({ id, name, weekdays, archived: false, ...more });
    const all = [a('1', 'Żonglerka', [2]), a('2', 'Łyżwy', [2, 4], { durationMin: 30 }), a('3', 'Joga', [3]), a('4', 'Basen', [2], { archived: true })];
    expect(dayAhead(day(WED), [], [], all, day(TUE)).activities).toEqual([
      { id: '2', name: 'Łyżwy', durationMin: 30 },
      { id: '1', name: 'Żonglerka', durationMin: null },
    ]);
  });
});
