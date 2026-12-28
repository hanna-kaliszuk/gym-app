import { describe, expect, it } from 'vitest';
import type { Activity, Session } from '../src/core';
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
      session('unknown', at(25, 12), { endedAt: undefined }),
      session('before', at(24, 23, 59)),
      session('after', at(26, 0, 0)),
      session('active', at(25, 10), { status: 'active' }),
    ];
    const sets = ['early', 'early', 'late', 'after'].map((sessionId) => ({ sessionId }));
    expect(dayHistory('2026-12-25', sessions, sets, [], []).workouts).toEqual([
      { sessionId: 'early', planName: 'early', startedAt: at(25, 0, 0), minutes: 50, setCount: 2 },
      { sessionId: 'unknown', planName: 'unknown', startedAt: at(25, 12), minutes: null, setCount: 0 },
      { sessionId: 'late', planName: 'late', startedAt: at(25, 23, 59), minutes: 58, setCount: 1 },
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
