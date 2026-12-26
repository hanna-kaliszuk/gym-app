import { describe, expect, it } from 'vitest';
import type { Plan, Session, Weekday } from '../src/core/db/types';
import { isQueuedPlan, nextQueuedPlan, nextTrainingDate } from '../src/core/domain/queue';
import { dateKey } from '../src/core/domain/dates';

// Week of Mon 2027-01-04 … Sun 2027-01-10 (local time).
const day = (d: number, h = 18) => new Date(2027, 0, d, h);
const MON = 4, TUE = 5, THU = 7, SUN = 10, NEXT_TUE = 12;

const plan = (id: string, weekday: Weekday | null, createdAt = 0): Plan => ({
  id,
  name: id,
  weekday,
  items: [],
  createdAt,
});

/** Simulates starting + finishing a workout the way the app does. */
function work(plans: Plan[], sessions: Session[], p: Plan, at: Date): Session[] {
  const s: Session = {
    id: `s${sessions.length}`,
    planId: p.id,
    planName: p.name,
    inQueue: p.weekday !== null && isQueuedPlan(p.id, plans, sessions),
    queueWeekday: p.weekday,
    status: 'done',
    startedAt: at.getTime(),
    exercises: [],
  };
  return [...sessions, s];
}

const A = plan('A', 1), B = plan('B', 3), C = plan('C', 6);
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
    const D = plan('D', null);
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
    const W = plan('W', 2, 99); // Wednesday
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
    expect(nextQueuedPlan([plan('X', null)], [])).toBeNull();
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
