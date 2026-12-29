import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GymDB } from '../src/core/db/db';
import type { Session, SetLog } from '../src/core/db/types';
import { changeTimes } from '../src/core/db/workoutTimes';

let db: GymDB;
let n = 0;
const MIN = 60_000;
const START = new Date(2027, 0, 4, 17, 30, 20).getTime();
const NOW = new Date(2027, 0, 10, 12).getTime();
const at = (min: number) => START + min * MIN;

const workout: Session = {
  id: 'w', planId: null, planName: 'Góra', inQueue: false, queueWeekday: null, status: 'done',
  startedAt: at(0), warmupStartedAt: at(0), warmupEndedAt: at(5), endedAt: at(190),
  pauses: [{ from: at(20), to: at(30) }, { from: at(100), to: at(110) }],
  exercises: [{ exerciseId: 'e', plannedSets: 1, restSec: 90, target: { load: 40, value: 8 }, firstTime: false, startedAt: at(10), endedAt: at(45) }],
};
const set: SetLog = { id: 's', sessionId: 'w', exerciseId: 'e', idx: 0, startedAt: at(44), endedAt: at(45), load: 40, value: 8, restBeforeSec: null };

beforeEach(async () => {
  db = new GymDB(`times-${n++}`);
  await db.sessions.add(workout);
  await db.sets.add(set);
});
afterEach(() => db.delete());

const change = (times: Parameters<typeof changeTimes>[2]) => changeTimes(db, 'w', times, NOW);
const saved = async () => (await db.sessions.get('w'))!;

describe('correcting when a workout was', () => {
  it('moves everything in it to another day', async () => {
    await change({ date: '2027-01-06' });
    const by = 2 * 24 * 60 * MIN;
    const s = await saved();
    expect([s.startedAt, s.warmupEndedAt, s.endedAt, s.pauses![1]!.to, s.exercises[0]!.endedAt]).toEqual([at(0), at(5), at(190), at(110), at(45)].map((t) => t + by));
    expect(await db.sets.get('s')).toMatchObject({ startedAt: at(44) + by, endedAt: at(45) + by });
  });

  it('the length is without pauses; the sets keep their times', async () => {
    await change({ date: '2027-01-04', minutes: 60 });
    const s = await saved();
    expect([s.startedAt, s.endedAt, s.pauses]).toEqual([at(0), at(70), workout.pauses]); // one pause of 10 min before the end
    // Also shorter than to the last set, e.g. when the clock of a set was left running
    await change({ date: '2027-01-04', minutes: 15 });
    expect((await saved()).endedAt).toBe(at(15));
    expect(await db.sets.get('s')).toEqual(set);
    for (const minutes of [0, NaN, 1.5, 1441, null]) await expect(change({ date: '2027-01-04', minutes })).rejects.toThrow('Wpisz czas w minutach');
    expect((await saved()).endedAt).toBe(at(15));
  });

  it('one that would not be over yet starts earlier', async () => {
    await change({ date: '2027-01-10', minutes: 60 });
    expect(await saved()).toMatchObject({ startedAt: NOW - 70 * MIN, endedAt: NOW });
    await changeTimes(db, 'w', { date: '2027-01-10', minutes: 90 }, NOW);
    expect(await saved()).toMatchObject({ startedAt: NOW - 100 * MIN, endedAt: NOW });
  });

  it('refuses a day to come; nothing is changed then', async () => {
    await expect(change({ date: '2027-01-11' })).rejects.toThrow('nie nadszedł');
    expect(await saved()).toEqual(workout);
  });

  it('a workout written down afterwards can get a length, and lose it', async () => {
    const { endedAt: _e, warmupStartedAt: _a, warmupEndedAt: _b, pauses: _p, ...rest } = workout;
    await db.sessions.put({ ...rest, addedLater: true });
    await change({ date: '2027-01-05' });
    expect(await saved()).not.toHaveProperty('endedAt');
    await change({ date: '2027-01-05', minutes: 45 });
    expect(await saved()).toMatchObject({ startedAt: at(24 * 60), endedAt: at(24 * 60 + 45) });
    await change({ date: '2027-01-05', minutes: null });
    expect(await saved()).not.toHaveProperty('endedAt');
  });
});
