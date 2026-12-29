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

const METRICS_V2 = [
  { id: 'weight', name: 'Waga ciała', unit: 'kg', builtin: true, archived: false, order: 0 },
  { id: 'arm', name: 'Ramię', unit: 'cm', builtin: true, archived: false, order: 4 },
  { id: 'chest', name: 'Klatka', unit: 'cm', builtin: true, archived: false, order: 5 },
];
const value = (metricId: string, date: string, v: number) => ({ id: `${metricId}|${date}`, metricId, date, value: v });
const VALUES_V2 = [value('weight', '2026-12-01', 62), value('arm', '2026-12-01', 30), value('arm', '2026-12-15', 31), value('chest', '2026-12-01', 90)];
const byId = <T extends { id: string }>(rows: T[]) => [...rows].sort((a, b) => a.id.localeCompare(b.id));

/** A database as version 2 left it. */
async function version2(name: string, metrics: object[], measurements: object[]) {
  const old = new Dexie(name);
  old.version(2).stores({
    exercises: 'id, name, archived',
    plans: 'id',
    sessions: 'id, status, startedAt, planId',
    sets: 'id, sessionId, [exerciseId+endedAt]',
    activities: 'id',
    activityChecks: '[activityId+date], date',
    metrics: 'id',
    measurements: 'id, [metricId+date]',
    photos: 'id, date, [pose+date]',
    settings: 'key',
  });
  await old.table('metrics').bulkAdd(metrics);
  await old.table('measurements').bulkAdd(measurements);
  old.close();
  return new GymDB(name);
}

it('update from version 2: „Ramię” is „Biceps” with its values, „Klatka” is gone with them', async () => {
  const db = await version2('migration-3', METRICS_V2, VALUES_V2);
  expect((await db.metrics.toArray()).map((m) => m.name).sort()).toEqual(['Biceps', 'Waga ciała']);
  expect(byId(await db.measurements.toArray())).toEqual(byId(VALUES_V2.filter((v) => v.metricId !== 'chest')));
  await db.delete();
});

it('an own „biceps” made before is joined with it; on the same day its value counts', async () => {
  const own = { id: 'x', name: 'biceps', unit: 'cm', builtin: false, archived: false, order: 6 };
  const db = await version2('migration-3-own', [...METRICS_V2, own], [...VALUES_V2, value('x', '2026-12-15', 32), value('x', '2026-12-20', 33)]);
  expect((await db.metrics.toArray()).map((m) => m.id).sort()).toEqual(['arm', 'weight']);
  const arm = (await db.measurements.toArray()).filter((m) => m.metricId === 'arm');
  expect(byId(arm)).toEqual([value('arm', '2026-12-01', 30), value('arm', '2026-12-15', 32), value('arm', '2026-12-20', 33)]);
  await db.delete();
});

it('a backup made by version 2 changes the same way when restored', async () => {
  const db = new GymDB('migration-3-backup');
  const files = unzipSync(await createBackup(db));
  const json = JSON.parse(strFromU8(files['backup.json']!));
  json.schemaVersion = 2;
  json.tables.metrics = METRICS_V2;
  json.tables.measurements = VALUES_V2;
  const parsed = parseBackup(zipSync({ ...files, 'backup.json': strToU8(JSON.stringify(json)) }), db.verno);
  expect(parsed.tables.metrics.map((m) => m.name)).toEqual(['Waga ciała', 'Biceps']);
  expect(parsed.counts.measurements).toBe(3);
  await db.delete();
});
