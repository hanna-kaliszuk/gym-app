import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Activity, Session } from '../src/core';
import { GymDB } from '../src/core/db/db';
import { addDoneActivity, createActivity, createOneOffActivity, removeDoneActivity } from '../src/core/db/plans';
import type { ActivityCheck } from '../src/core/db/types';
import { dayHistory } from '../src/core/domain/dayHistory';

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime();
const session = (id: string, startedAt: number, over: Partial<Session> = {}): Session => ({
  id,
  planId: null,
  planName: id,
  inQueue: false,
  queueWeekday: null,
  status: 'done',
  startedAt,
  endedAt: startedAt + 58 * 60_000,
  exercises: [],
  ...over,
});
const activity = (id: string, over: Partial<Activity> = {}): Activity => ({ id, name: id, weekdays: [1], archived: false, ...over });
const check = (activityId: string, day: number, checkedAt: number): ActivityCheck => ({ activityId, date: `2026-12-${day}`, checkedAt });

describe('history of one day', () => {
  it('its finished workouts by hour, with the time without pauses and the number of sets', () => {
    const sessions = [
      session('late', at(25, 23, 59)),
      session('early', at(25, 0, 0), { pauses: [{ from: at(25, 0, 10), to: at(25, 0, 18) }] }),
      session('unknown', at(25, 12), { endedAt: undefined, addedLater: true, hourUnknown: true }),
      session('before', at(24, 23, 59)),
      session('after', at(26, 0, 0)),
      session('active', at(25, 10), { status: 'active' }),
    ];
    const sets = ['early', 'early', 'late', 'after'].map((sessionId) => ({ sessionId }));
    expect(dayHistory('2026-12-25', sessions, sets, [], []).workouts).toEqual([
      { sessionId: 'early', planName: 'early', startedAt: at(25, 0, 0), hourKnown: true, minutes: 50, setCount: 2 },
      { sessionId: 'unknown', planName: 'unknown', startedAt: at(25, 12), hourKnown: false, minutes: null, setCount: 0 },
      { sessionId: 'late', planName: 'late', startedAt: at(25, 23, 59), hourKnown: true, minutes: 58, setCount: 1 },
    ]);
  });

  it('activities in the order they were ticked, also deleted ones; the others can be added', () => {
    const activities = [
      activity('Walk', { durationMin: 45 }),
      activity('Yoga', { archived: true }),
      activity('Swim'),
      activity('Bike'),
      activity('Old', { archived: true, inArchive: true }),
      activity('Kayak', { archived: true, onceOn: '2026-12-24' }),
    ];
    const checks = [check('Walk', 25, 5), check('Yoga', 25, 3), check('Swim', 24, 1), check('gone', 25, 1)];
    const day = dayHistory('2026-12-25', [], [], activities, checks);
    expect(day.activities).toEqual([
      { id: 'Yoga', name: 'Yoga', durationMin: null },
      { id: 'Walk', name: 'Walk', durationMin: 45 },
    ]);
    expect(day.otherActivities.map((a) => a.id)).toEqual(['Bike', 'Swim']);
  });
});

describe('activities of a chosen day', () => {
  const now = at(28, 20);
  let db: GymDB;
  let n = 0;
  beforeEach(() => {
    db = new GymDB(`day-${n++}`);
  });
  afterEach(() => db.delete());
  const ticks = async () => (await db.activityChecks.toArray()).map((c) => c.date).sort();

  it('added to a past day and removed from it; other days and the activity stay', async () => {
    const walk = await createActivity(db, { name: 'Walk', weekdays: [1] });
    await addDoneActivity(db, walk.id, '2026-12-22', now);
    await addDoneActivity(db, walk.id, '2025-02-28', now); // however long ago, on any weekday
    await addDoneActivity(db, walk.id, '2026-12-22', now + 5); // again: nothing changes
    expect(await ticks()).toEqual(['2025-02-28', '2026-12-22']);
    expect((await db.activityChecks.get([walk.id, '2026-12-22']))?.checkedAt).toBe(now);
    await removeDoneActivity(db, walk.id, '2026-12-22');
    expect(await ticks()).toEqual(['2025-02-28']);
    expect(await db.activities.get(walk.id)).toEqual(walk);
  });

  it('refuses a day to come, a wrong date and an activity not in use', async () => {
    const walk = await createActivity(db, { name: 'Walk', weekdays: [1] });
    await expect(addDoneActivity(db, walk.id, '2026-12-29', now)).rejects.toThrow('Ten dzień jeszcze nie nadszedł');
    for (const wrong of ['2026-02-30', '2026-1-1', 'x', ''])
      await expect(addDoneActivity(db, walk.id, wrong, now)).rejects.toThrow('Nieprawidłowa data');
    await expect(addDoneActivity(db, 'none', '2026-12-22', now)).rejects.toThrow('Nie ma takiej aktywności');
    await db.activities.update(walk.id, { archived: true });
    await expect(addDoneActivity(db, walk.id, '2026-12-22', now)).rejects.toThrow('Nie ma takiej aktywności');
    expect(await ticks()).toEqual([]);
  });

  it('a one-off one belongs to its past day, and goes completely when removed', async () => {
    expect(await createOneOffActivity(db, { name: 'Kayak', durationMin: 90 }, now, '2026-12-22')).toBeNull();
    const [kayak] = await db.activities.toArray();
    expect(kayak).toMatchObject({ onceOn: '2026-12-22', archived: true, weekdays: [], durationMin: 90 });
    expect(await ticks()).toEqual(['2026-12-22']);
    expect(await createOneOffActivity(db, { name: 'kayak' }, now, '2026-12-22')).toMatch(/już istnieje/);
    expect(await createOneOffActivity(db, { name: 'Kayak' }, now)).toBeNull(); // today is another day
    await removeDoneActivity(db, kayak!.id, '2026-12-22');
    expect(await ticks()).toEqual(['2026-12-28']);
    expect(await db.activities.get(kayak!.id)).toBeUndefined();
  });
});
