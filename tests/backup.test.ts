import 'fake-indexeddb/auto';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  BACKUP_FORMAT,
  backupFileName,
  backupReminderDue,
  createBackup,
  LAST_EXPORT_KEY,
  markExported,
  oldestDataAt,
  parseBackup,
  restoreBackup,
  TABLES,
} from '../src/core/backup/backup';
import { addPhoto, saveMeasurement } from '../src/core/db/body';
import { GymDB } from '../src/core/db/db';
import { createExercise, createPlan, addPlanItem } from '../src/core/db/plans';
import { startSession } from '../src/core/db/repo';
import { endSet, endWarmup, finishWorkout, saveSet, startSet } from '../src/core/db/workout';

let db: GymDB;
let n = 0;
beforeEach(async () => {
  db = new GymDB(`backup-${n++}`);
  await db.open();
});
afterEach(async () => {
  db.close();
  await db.delete();
});

const bytes = (...b: number[]) => new Uint8Array(b).buffer;

/** A bit of everything: plan, finished workout with a set, measurement, photo, settings. */
async function seed(target: GymDB) {
  const ex = await createExercise(target, { name: 'Goblet squat', type: 'weight', unilateral: false, lower: 8, upper: 12, increment: 2 }, []);
  const plan = await createPlan(target, 'Dół');
  await addPlanItem(target, plan.id, ex.id);
  const s = await startSession(target, (await target.plans.get(plan.id))!, 1_000);
  await endWarmup(target, s.id, 2_000);
  await startSet(target, s.id, 3_000);
  await endSet(target, s.id, 4_000);
  await saveSet(target, s.id, { load: 16, value: 10 });
  await finishWorkout(target, s.id, 6_000);
  await saveMeasurement(target, 'weight', '2027-01-04', 62.4);
  await addPhoto(target, { date: '2027-01-04', pose: 'front', mime: 'image/jpeg', image: bytes(1, 2, 3), thumb: bytes(9), width: 3, height: 1 });
  await target.settings.put({ key: 'theme', value: 'dark' });
}

async function dump(target: GymDB) {
  const out: Record<string, unknown[]> = {};
  for (const t of TABLES) {
    const rows = await target.table(t).toArray();
    out[t] = rows
      .map((r) => (t === 'photos' ? { ...r, image: [...new Uint8Array(r.image)], thumb: [...new Uint8Array(r.thumb)] } : r))
      .filter((r) => !(t === 'settings' && (r as { key: string }).key === LAST_EXPORT_KEY));
  }
  return out;
}

describe('backup', () => {
  it('covers every table of the database', () => {
    expect([...TABLES].sort()).toEqual(db.tables.map((t) => t.name).sort());
  });

  it('export → wipe → import restores everything, photos included (spec §13)', async () => {
    await seed(db);
    const before = await dump(db);
    const zip = await createBackup(db, Date.UTC(2027, 0, 5));

    // A wiped app (fresh database), then restore.
    const fresh = new GymDB(`backup-fresh-${n++}`);
    await fresh.open();
    const parsed = parseBackup(zip, fresh.verno);
    expect(parsed.counts).toEqual({ sessions: 1, sets: 1, photos: 1, measurements: 1, plans: 1, exercises: 1 });
    await restoreBackup(fresh, parsed);
    expect(await dump(fresh)).toEqual(before);
    expect((await fresh.settings.get(LAST_EXPORT_KEY))?.value).toBe(Date.UTC(2027, 0, 5));
    fresh.close();
    await fresh.delete();
  });

  it('import replaces existing data (nothing old is left behind)', async () => {
    await seed(db);
    const zip = await createBackup(db);
    await db.exercises.add({ id: 'extra', name: 'Extra', type: 'weight', unilateral: false, lower: 1, upper: 2, increment: 1, archived: false, createdAt: 0 });
    await db.sessions.clear();
    await restoreBackup(db, parseBackup(zip, db.verno));
    expect(await db.exercises.get('extra')).toBeUndefined();
    expect(await db.sessions.count()).toBe(1);
  });

  it('zip layout: backup.json + photos as separate JPEG files, no bytes inside the JSON', async () => {
    await seed(db);
    const entries = unzipSync(await createBackup(db));
    const names = Object.keys(entries).sort();
    expect(names).toHaveLength(3);
    expect(names[0]).toBe('backup.json');
    expect(names[1]).toMatch(/^photos\/[0-9a-f-]+\.jpg$/);
    expect(names[2]).toMatch(/^photos\/[0-9a-f-]+\.thumb\.jpg$/);
    const json = JSON.parse(strFromU8(entries['backup.json']!));
    expect(json.format).toBe(BACKUP_FORMAT);
    expect(json.tables.photos[0]).not.toHaveProperty('image');
  });

  it('refuses files that are not a valid backup, with a clear message', async () => {
    await seed(db);
    const good = unzipSync(await createBackup(db));
    const json = JSON.parse(strFromU8(good['backup.json']!));
    const rezip = (j: unknown, extra: Record<string, Uint8Array> = {}) =>
      zipSync({ ...good, 'backup.json': strToU8(JSON.stringify(j)), ...extra });
    const photoName = Object.keys(good).find((k) => k.endsWith('.thumb.jpg'))!;
    const withoutPhoto = { ...good };
    delete withoutPhoto[photoName];

    expect(() => parseBackup(new Uint8Array([1, 2, 3]), db.verno)).toThrow(/nie jest plik kopii/);
    expect(() => parseBackup(zipSync({ 'x.txt': strToU8('hi') }), db.verno)).toThrow(/brakuje backup.json/);
    expect(() => parseBackup(rezip({ ...json, format: 'other' }), db.verno)).toThrow(/nie jest kopia z tej aplikacji/);
    expect(() => parseBackup(rezip({ ...json, schemaVersion: db.verno + 1 }), db.verno)).toThrow(/nowszej wersji/);
    expect(() => parseBackup(rezip({ ...json, tables: { ...json.tables, sets: [{ id: 'x' }] } }), db.verno)).toThrow(/sets, wiersz 1/);
    expect(() => parseBackup(zipSync(withoutPhoto), db.verno)).toThrow(/brakuje pliku zdjęcia/);
  });

  it('a failed restore changes nothing (one transaction)', async () => {
    await seed(db);
    const parsed = parseBackup(await createBackup(db), db.verno);
    await db.exercises.add({ id: 'keep', name: 'Keep', type: 'weight', unilateral: false, lower: 1, upper: 2, increment: 1, archived: false, createdAt: 0 });
    // Two rows with the same id make bulkAdd fail halfway through.
    parsed.tables.sets = [...parsed.tables.sets, ...parsed.tables.sets];
    await expect(restoreBackup(db, parsed)).rejects.toThrow();
    expect(await db.exercises.get('keep')).toBeDefined();
  });

  it('file name', () => {
    expect(backupFileName(new Date(2027, 0, 5))).toBe('trening-kopia-2027-01-05.zip');
  });
});

describe('backup reminder (spec §11: more than 30 days)', () => {
  const day = 86_400_000;
  const now = Date.UTC(2027, 5, 1);
  it.each([
    [now - 30 * day, null, false],
    [now - 31 * day, null, true],
    [null, null, false], // nothing to back up
    [null, now - 10 * day, false], // never exported, but data is new
    [null, now - 31 * day, true],
  ])('last export %s, oldest data %s → %s', (last, oldest, due) => {
    expect(backupReminderDue(last, oldest, now)).toBe(due);
  });

  it('oldest data across workouts, measurements and photos; export is recorded', async () => {
    expect(await oldestDataAt(db)).toBeNull();
    await seed(db);
    expect(await oldestDataAt(db)).toBe(1_000); // the workout started at t=1000
    await markExported(db, 42);
    expect((await db.settings.get(LAST_EXPORT_KEY))?.value).toBe(42);
  });
});
