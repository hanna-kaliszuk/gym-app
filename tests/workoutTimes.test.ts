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
  it('moves everything in it to another day and hour', async () => {
    await change({ date: '2027-01-06', hour: '18:00' });
    const by = new Date(2027, 0, 6, 18).getTime() - START;
    const s = await saved();
    expect([s.startedAt, s.warmupEndedAt, s.endedAt, s.pauses![1]!.to, s.exercises[0]!.endedAt]).toEqual([at(0), at(5), at(190), at(110), at(45)].map((t) => t + by));
    expect(await db.sets.get('s')).toMatchObject({ startedAt: at(44) + by, endedAt: at(45) + by });
  });

  it('the length is without pauses; only the end moves, not before the last set', async () => {
    await change({ date: '2027-01-04', hour: '17:30', minutes: 60 });
    const s = await saved();
    expect([s.startedAt, s.endedAt]).toEqual([at(0), at(70)]); // seconds of the start stay; one pause of 10 min
    expect(s.pauses).toEqual([workout.pauses![0]]); // the other one was after the end
    await expect(change({ date: '2027-01-04', hour: '17:30', minutes: 34 })).rejects.toThrow('po 35 min');
    await expect(change({ date: '2027-01-04', hour: '17:30', minutes: NaN })).rejects.toThrow('Wpisz czas w minutach');
    expect((await saved()).endedAt).toBe(at(70));
  });

  it('refuses the future and a missing hour; nothing is changed then', async () => {
    await expect(change({ date: '2027-01-11', hour: '10:00' })).rejects.toThrow('nie nadszedł');
    await expect(change({ date: '2027-01-10', hour: '13:00' })).rejects.toThrow('nie minęła');
    await expect(change({ date: '2027-01-10', hour: '11:00' })).rejects.toThrow('w przyszłości');
    await expect(change({ date: '2027-01-05', hour: null })).rejects.toThrow('Wpisz godzinę');
    expect(await saved()).toEqual(workout);
  });

  it('a workout written down afterwards may have no hour', async () => {
    const { endedAt: _e, warmupStartedAt: _a, warmupEndedAt: _b, pauses: _p, ...rest } = workout;
    await db.sessions.put({ ...rest, addedLater: true });
    await change({ date: '2027-01-05', hour: null });
    expect(await saved()).toMatchObject({ startedAt: new Date(2027, 0, 5, 12).getTime(), hourUnknown: true });
    await change({ date: '2027-01-05', hour: '08:15' });
    expect((await saved()).hourUnknown).toBeUndefined();
  });
});
