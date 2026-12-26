import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { expect, it } from 'vitest';
import { createBackup, parseBackup } from '../src/core/backup/backup';
import { GymDB } from '../src/core/db/db';

const OLD_PLANS = [
  { id: 'a', name: 'A', weekday: 0, items: [{ exerciseId: 'e', sets: 3, restSec: 90 }], createdAt: 1 }, // 0 = Monday
  { id: 'b', name: 'B', weekday: null, items: [], createdAt: 2 },
];
const NEW_PLANS = [
  { id: 'a', name: 'A', weekdays: [0], items: OLD_PLANS[0]!.items, createdAt: 1 },
  { id: 'b', name: 'B', weekdays: [], items: [], createdAt: 2 },
];

it('update from version 1: plans keep their day, everything else is untouched', async () => {
  // The tables exactly as published in version 1.
  const old = new Dexie('migration');
  old.version(1).stores({
    exercises: 'id, name, archived',
    plans: 'id, weekday',
    sessions: 'id, status, startedAt, planId',
    sets: 'id, sessionId, [exerciseId+endedAt]',
    activities: 'id',
    activityChecks: '[activityId+date], date',
    metrics: 'id',
    measurements: 'id, [metricId+date]',
    photos: 'id, date, [pose+date]',
    settings: 'key',
  });
  await old.table('plans').bulkAdd(OLD_PLANS);
  const session = { id: 's', planId: 'a', planName: 'A', inQueue: true, queueWeekday: 0, status: 'done', startedAt: 5, exercises: [] };
  await old.table('sessions').add(session);
  await old.table('settings').add({ key: 'theme', value: 'dark' });
  old.close();

  const db = new GymDB('migration');
  expect(await db.plans.toArray()).toEqual(NEW_PLANS);
  expect(await db.sessions.toArray()).toEqual([session]);
  expect((await db.settings.get('theme'))?.value).toBe('dark');
  await db.delete();
});

it('a backup made by version 1 can still be restored', async () => {
  const db = new GymDB('migration-backup');
  const files = unzipSync(await createBackup(db));
  const json = JSON.parse(strFromU8(files['backup.json']!));
  json.schemaVersion = 1;
  json.tables.plans = OLD_PLANS;
  const parsed = parseBackup(zipSync({ ...files, 'backup.json': strToU8(JSON.stringify(json)) }), db.verno);
  expect(parsed.tables.plans).toEqual(NEW_PLANS);
  await db.delete();
});
