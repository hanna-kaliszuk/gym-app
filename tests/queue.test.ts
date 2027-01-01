import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { buildTrainingHome } from '../src/core/api/training';
import type { Plan, Session, Weekday } from '../src/core/db/types';
import { nextInQueue, nextQueuedPlan, nextTrainingDate, plansByDay, plansFromNext, plansOn } from '../src/core/domain/queue';
import { dateKey } from '../src/core/domain/dates';

// Week of Mon 2027-01-04 … Sun 2027-01-10 (local time).
const day = (d: number, h = 18) => new Date(2027, 0, d, h);
const MON = 4, TUE = 5, THU = 7, SUN = 10, NEXT_TUE = 12;

const plan = (id: string, weekdays: Weekday[], createdAt = 0): Plan => ({
  id,
  name: id,
  weekdays,
  items: [],
  createdAt,
});

/** Simulates starting + finishing a workout the way the app does. */
function work(plans: Plan[], sessions: Session[], p: Plan, at: Date): Session[] {
  const next = nextInQueue(plans, sessions);
  const inQueue = next?.plan.id === p.id;
  const s: Session = {
    id: `s${sessions.length}`,
    planId: p.id,
    planName: p.name,
    inQueue,
    queueWeekday: inQueue ? next!.weekday : null,
    status: 'done',
    startedAt: at.getTime(),
    exercises: [],
  };
  return [...sessions, s];
}

const A = plan('A', [1]), B = plan('B', [3]), C = plan('C', [6]);
const plans = [C, A, B]; // order in storage doesn't matter

describe('queue (spec §8)', () => {
  it('starts with the first plan of the week', () => {
    expect(nextQueuedPlan(plans, [])?.id).toBe('A');
  });

  it('skipped Tuesday → A on Thursday, B on Sunday, C next Tuesday (§13)', () => {
    let s: Session[] = [];
    // Tuesday: nothing done.
    expect(nextQueuedPlan(plans, s)?.id).toBe('A'); // Thursday shows A
    s = work(plans, s, A, day(THU));
    expect(nextQueuedPlan(plans, s)?.id).toBe('B'); // Sunday shows B
    s = work(plans, s, B, day(SUN));
    expect(nextQueuedPlan(plans, s)?.id).toBe('C'); // next Tuesday shows C
    s = work(plans, s, C, day(NEXT_TUE));
    expect(nextQueuedPlan(plans, s)?.id).toBe('A');
  });

  it('case 1: the queued plan done on a rest day moves the queue', () => {
    const s = work(plans, [], A, day(MON));
    expect(s[0]!.inQueue).toBe(true);
    expect(nextQueuedPlan(plans, s)?.id).toBe('B'); // Tuesday shows B
  });

  it('case 2: a plan picked out of order is a one-off', () => {
    const s = work(plans, [], C, day(TUE));
    expect(s[0]!.inQueue).toBe(false);
    expect(nextQueuedPlan(plans, s)?.id).toBe('A');
  });

  it('a plan without a day never moves the queue', () => {
    const D = plan('D', []);
    const all = [...plans, D];
    const s = work(all, [], D, day(TUE));
    expect(s[0]!.inQueue).toBe(false);
    expect(nextQueuedPlan(all, s)?.id).toBe('A');
  });

  it('active (unfinished) workouts do not move the queue', () => {
    const s = work(plans, [], A, day(TUE));
    s[0]!.status = 'active';
    expect(nextQueuedPlan(plans, s)?.id).toBe('A');
  });

  it('a new plan with a day joins the cycle in weekday order', () => {
    let s = work(plans, [], A, day(TUE));
    const W = plan('W', [2], 99); // Wednesday
    const all = [...plans, W];
    expect(nextQueuedPlan(all, s)?.id).toBe('W');
    s = work(all, s, W, day(MON + 2));
    expect(nextQueuedPlan(all, s)?.id).toBe('B');
  });

  it('if the last queued plan was deleted, continues after its weekday', () => {
    const s = work(plans, [], A, day(TUE));
    const s2 = work(plans, s, B, day(THU));
    expect(nextQueuedPlan([A, C], s2)?.id).toBe('C');
  });

  it('no plans with days → no queue', () => {
    expect(nextQueuedPlan([plan('X', [])], [])).toBeNull();
  });
});

describe('a plan on several days', () => {
  const P = plan('P', [3, 6]), Q = plan('Q', [4]); // P: Thu + Sun, Q: Fri
  const names = (all: Plan[], count: number) => {
    let s: Session[] = [];
    const out: string[] = [];
    for (let i = 0; i < count; i++) {
      const next = nextQueuedPlan(all, s)!;
      out.push(next.id);
      s = work(all, s, next, day(MON + i));
    }
    return out;
  };

  it('has a turn on each of its days', () => {
    expect(names([Q, P], 6)).toEqual(['P', 'Q', 'P', 'P', 'Q', 'P']); // Thu Fri Sun | Thu Fri Sun
  });

  it('a single plan on two days is always next', () => {
    expect(names([P], 3)).toEqual(['P', 'P', 'P']);
  });

  it('adding a day does not lose the place in the queue', () => {
    const s = work([plan('P', [3]), Q], [], plan('P', [3]), day(THU));
    expect(nextInQueue([P, Q], s)).toMatchObject({ plan: { id: 'Q' }, weekday: 4 });
  });

  it('when the day done last is taken away, continues after it', () => {
    const s = work([P, Q], [], P, day(THU)); // Thursday's turn
    expect(nextInQueue([plan('P', [0, 6]), Q], s)).toMatchObject({ plan: { id: 'Q' } });
  });

  it('each day counts as a training day; plans are listed once', () => {
    expect(dateKey(nextTrainingDate([P, Q], [], day(9))!)).toBe('2027-01-10'); // Saturday → Sunday
    expect(plansByDay([plan('X', []), Q, P]).map((p) => p.id)).toEqual(['P', 'Q', 'X']);
  });

  it('plans of one day: only those on it, the older one first, then by name', () => {
    const list = [plan('New', [2], 5), plan('B', [2, 4], 1), plan('A', [2], 1), plan('Other', [3]), plan('Free', [])];
    expect(plansOn(list, 2).map((p) => p.id)).toEqual(['A', 'B', 'New']);
    expect(plansOn(list, 4).map((p) => p.id)).toEqual(['B']);
    expect(plansOn(list, 0)).toEqual([]);
  });
});

describe('the order of plans to start', () => {
  const ids = (list: Plan[]) => list.map((p) => p.id);

  it('the next one first, then the others as their turns come, around the week', () => {
    expect(ids(plansFromNext(plans, []))).toEqual(['A', 'B', 'C']);
    const s = work(plans, [], A, day(TUE));
    expect(ids(plansFromNext(plans, s))).toEqual(['B', 'C', 'A']);
    expect(ids(plansFromNext(plans, work(plans, s, B, day(THU))))).toEqual(['C', 'A', 'B']);
  });

  it('a plan on several days is there once, at its nearest turn', () => {
    const P = plan('P', [0, 4]), Q = plan('Q', [2]), R = plan('R', [5]); // P Mon, Q Wed, P Fri, R Sat
    const all = [R, Q, P];
    let s: Session[] = [];
    expect(ids(plansFromNext(all, s))).toEqual(['P', 'Q', 'R']);
    s = work(all, s, P, day(MON));
    expect(ids(plansFromNext(all, s))).toEqual(['Q', 'P', 'R']);
    s = work(all, s, Q, day(MON + 2));
    expect(ids(plansFromNext(all, s))).toEqual(['P', 'R', 'Q']); // Friday's turn, not Monday's
  });

  it('plans without a day last, by name in Polish', () => {
    const free = ['Żuraw', 'Zebra', 'Łydki', 'Lekki', 'Plan 10', 'Plan 2'].map((name) => plan(name, []));
    expect(ids(plansFromNext([...free, ...plans], []))).toEqual(['A', 'B', 'C', 'Lekki', 'Łydki', 'Plan 2', 'Plan 10', 'Zebra', 'Żuraw']);
    expect(ids(plansFromNext(free.slice(0, 2), []))).toEqual(['Zebra', 'Żuraw']); // no queue at all
    expect(plansFromNext([], [])).toEqual([]);
  });

  describe('in the window for starting a workout', () => {
    const full = (p: Plan): Plan => ({ ...p, items: [{ exerciseId: 'e', sets: 3, restSec: 90 }] });
    const home = (all: Plan[], sessions: Session[] = []) =>
      buildTrainingHome({ plans: all, sessions, activities: [], checks: [], exercises: [], sets: [], lastExport: null, oldest: null, queueReset: null }, day(SUN));

    it('starts with the default plan and marks the next one in the queue', () => {
      const all = [C, A, B].map(full);
      const h = home(all, work(all, [], all[1]!, day(TUE)));
      expect(h.startPlans.map((o) => [o.plan.id, o.inQueue])).toEqual([['B', true], ['C', false], ['A', false]]);
      expect(h.defaultPlan?.id).toBe('B');
      expect(ids(h.otherPlans.map((o) => o.plan))).toEqual(['A', 'B', 'C']); // as before
    });

    it('leaves out plans without exercises; the default plan is still first', () => {
      const h = home([full(C), A, full(B)]); // A is next, but cannot be started
      expect(h.defaultPlan?.id).toBe('C');
      expect(h.startPlans.map((o) => [o.plan.id, o.inQueue])).toEqual([['C', false], ['B', false]]);
      expect(home([A]).startPlans).toEqual([]);
    });
  });
});

describe('next training date', () => {
  it('finds the nearest training day from today', () => {
    expect(dateKey(nextTrainingDate(plans, [], day(MON))!)).toBe('2027-01-05');
    expect(dateKey(nextTrainingDate(plans, [], day(TUE))!)).toBe('2027-01-05');
    expect(dateKey(nextTrainingDate(plans, [], day(SUN - 1))!)).toBe('2027-01-10');
  });

  it('skips today once a workout is done today', () => {
    const s = work(plans, [], A, day(TUE, 8));
    expect(dateKey(nextTrainingDate(plans, s, day(TUE, 20))!)).toBe('2027-01-07');
  });

  it('wraps around the week', () => {
    const s = work(plans, [], C, day(SUN, 8));
    expect(dateKey(nextTrainingDate(plans, s, day(SUN, 20))!)).toBe('2027-01-12');
  });
});
