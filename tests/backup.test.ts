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
  checkBackupSize,
  MAX_BACKUP_BYTES,
  MAX_DATA_BYTES,
  parseBackup,
  restoreBackup,
  TABLES,
} from '../src/core/backup/backup';
import { addPhotos, saveDay } from '../src/core/db/body';
import { BUILTIN_METRICS, GymDB } from '../src/core/db/db';
import { createExercise, createPlan, addPlanItem } from '../src/core/db/plans';
import { resetAll } from '../src/core/db/reset';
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

const JPEG = [0xff, 0xd8, 0xff]; // how every JPEG file starts
const bytes = (...b: number[]) => new Uint8Array(b).buffer;

/** A bit of everything: plan, finished workout with a set, measurement, photo, settings. */
async function seed(target: GymDB) {
  const ex = await createExercise(target, { name: 'Goblet squat', type: 'weight', unilateral: true, lower: 8, upper: 12, increment: 2 }, []);
  const plan = await createPlan(target, 'Dół');
  await addPlanItem(target, plan.id, ex.id);
  const s = await startSession(target, (await target.plans.get(plan.id))!, 1_000);
  await endWarmup(target, s.id, 2_000);
  await startSet(target, s.id, 3_000);
  await endSet(target, s.id, 4_000);
  await saveSet(target, s.id, { load: 16, value: 10 });
  await finishWorkout(target, s.id, 6_000);
  await saveDay(target, '2027-01-04', { weight: 62.4 });
  await addPhotos(target, [{ date: '2027-01-04', pose: 'front', mime: 'image/jpeg', image: bytes(...JPEG, 1, 2, 3), thumb: bytes(...JPEG, 9), width: 3, height: 1, crop: { x: 0.5, y: 0.5, zoom: 2 } }]);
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
    expect((await fresh.sets.toArray())[0]!.side).toBe('L');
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

describe('a harmful or damaged backup is refused before anything is saved', () => {
  let files: Record<string, Uint8Array>;
  let json: { exportedAt: number; tables: Record<string, Record<string, unknown>[]> };
  beforeEach(async () => {
    await seed(db);
    files = unzipSync(await createBackup(db));
    json = JSON.parse(strFromU8(files['backup.json']!));
  });
  const parse = (extra: Record<string, Uint8Array> = {}) =>
    parseBackup(zipSync({ ...files, 'backup.json': strToU8(JSON.stringify(json)), ...extra }), db.verno);

  it('too big a file is refused by its size alone', () => {
    expect(() => checkBackupSize(MAX_BACKUP_BYTES)).not.toThrow();
    expect(() => checkBackupSize(MAX_BACKUP_BYTES + 1)).toThrow(/za duży \(501 MB\).*najwyżej 500 MB/);
  });

  it('a small file that unpacks into a huge one ("zip bomb")', () => {
    const bomb = zipSync({ 'backup.json': new Uint8Array(MAX_DATA_BYTES + 1) });
    expect(bomb.length).toBeLessThan(100_000);
    expect(() => parseBackup(bomb, db.verno)).toThrow(/za dużo danych/);
    // The same with a false size written in the file: 10 bytes, in both places it is kept.
    const view = new DataView(bomb.buffer, bomb.byteOffset);
    view.setUint32(22, 10, true);
    for (let i = bomb.length - 22; i > 0; i--) if (view.getUint32(i, true) === 0x02014b50) view.setUint32(i + 24, 10, true);
    expect(() => parseBackup(bomb, db.verno)).toThrow(/za dużo danych/);
  });

  it('photos: too big, not a JPEG, or another type', () => {
    const image = Object.keys(files).find((k) => /[0-9a-f]\.jpg$/.test(k))!;
    expect(() => parse({ [image]: new Uint8Array(11 * 1_048_576) })).toThrow(/za dużo danych/);
    expect(() => parse({ [image]: strToU8('<svg onload="alert(1)">') })).toThrow(/Zdjęcie z 2027-01-04/);
    json.tables.photos![0]!.mime = 'image/svg+xml';
    expect(() => parse()).toThrow(/photos, wiersz 1, pole mime/);
  });

  it('a truncated file, also cut at every place near the end', async () => {
    const zip = await createBackup(db);
    for (const cut of [1, 10, 21, 30, 100, Math.floor(zip.length / 2), zip.length - 5])
      expect(() => parseBackup(zip.slice(0, zip.length - cut), db.verno), `cut ${cut}`).toThrow(/plik kopii/);
  });

  it.each<[string, string, unknown]>([
    ['exercises', 'name', { html: '<b>' }],
    ['exercises', 'type', 'other'],
    ['exercises', 'startLoad', '5'],
    ['plans', 'weekdays', [7]],
    ['plans', 'items', [{ exerciseId: 'x', sets: 1e9, restSec: 90 }]], // would draw a billion rows
    ['plans', 'items', [null]],
    ['sessions', 'planName', 'x'.repeat(2001)],
    ['sessions', 'startedAt', 1e300], // not a date: showing it fails
    ['sessions', 'exercises', [{ exerciseId: 'x' }]],
    ['sessions', 'pauses', [{}]],
    ['sessions', 'status', 'active'], // without its live state
    ['sessions', 'live', { exIdx: 0, phase: 'rest', since: 1, chosen: { exIdx: 0, load: '40' } }],
    ['sets', 'value', null],
    ['sets', 'side', 'X'],
    ['measurements', 'date', 'javascript:alert(1)'],
    ['photos', 'pose', 'x'],
    ['photos', 'crop', { x: 0.5, y: '0', zoom: 1 }],
  ])('%s.%s = %j', (table, field, value) => {
    json.tables[table]![0]![field] = value;
    expect(() => parse()).toThrow(new RegExp(`${table}, wiersz 1, pole`));
  });

  it('photos from before cropping are accepted', () => {
    delete json.tables.photos![0]!.crop;
    expect(() => parse()).not.toThrow();
  });

  it('a one-off activity is accepted, but only with a proper date', () => {
    json.tables.activities = [{ id: 'a', name: 'Kayak', weekdays: [], archived: true, onceOn: '2027-01-05' }];
    expect(() => parse()).not.toThrow();
    json.tables.activities![0]!.onceOn = 'today';
    expect(() => parse()).toThrow(/activities, wiersz 1, pole/);
  });

  it('what was archived or deleted later is accepted, but only as yes or no', () => {
    json.tables.activities = [{ id: 'a', name: 'Yoga', weekdays: [1], archived: true, inArchive: true }];
    json.tables.sessions![0]!.setsDeleted = true;
    expect(() => parse()).not.toThrow();
    json.tables.activities![0]!.inArchive = 'yes';
    expect(() => parse()).toThrow(/activities, wiersz 1, pole/);
  });

  it('a workout written down afterwards is accepted, but its marks only as yes or no', () => {
    const session = json.tables.sessions![0]!;
    delete session.endedAt;
    Object.assign(session, { addedLater: true, hourUnknown: true });
    expect(parse().tables.sessions![0]).toMatchObject({ addedLater: true, hourUnknown: true });
    session.hourUnknown = 1;
    expect(() => parse()).toThrow(/sessions, wiersz 1, pole/);
  });

  it('an archived plan is accepted, but only as yes or no', () => {
    json.tables.plans = [{ id: 'p', name: 'Góra', weekdays: [1], items: [], archived: true, archivedAt: 1000 }];
    expect(() => parse()).not.toThrow();
    json.tables.plans![0]!.archived = 'yes';
    expect(() => parse()).toThrow(/plans, wiersz 1, pole/);
  });

  it('sets from before sides were recorded are still accepted', () => {
    delete json.tables.sets![0]!.side;
    expect(parse().counts.sets).toBe(1);
  });

  it('targets per set are accepted, also when missing (older workouts), but only as numbers', () => {
    const exercise = { exerciseId: 'e', plannedSets: 2, restSec: 90, target: { load: 40, value: 10 } };
    const withValues = (more: object) => (json.tables.sessions![0]!.exercises = [{ ...exercise, ...more }]);
    for (const more of [{}, { setValues: [10, 9] }]) {
      withValues(more);
      expect(parse().counts.sessions).toBe(1);
    }
    withValues({ setValues: ['10'] });
    expect(() => parse()).toThrow(/sessions, wiersz 1, pole/);
  });

  it('a load chosen during the rest is accepted, also when cleared or missing', () => {
    const live = { exIdx: 0, phase: 'rest', since: 1 };
    for (const more of [{}, { chosen: { exIdx: 0, load: 40 } }, { chosen: { exIdx: 0, load: null } }]) {
      json.tables.sessions![0]!.live = { ...live, ...more };
      expect(parse().counts.sessions).toBe(1);
    }
  });

  it('the goal of the body and the reminders come back; damaged ones are left out', () => {
    const restored = (key: string, value: unknown) => {
      json.tables.settings = [{ key, value }];
      return parse().tables.settings.length;
    };
    const goal = { metricId: 'thigh', start: 60, target: 85, startDate: '2026-07-06', endDate: null, reachedSeen: true };
    expect(restored('bodyGoal', goal)).toBe(1);
    expect(restored('bodyGoal', { ...goal, start: null, target: null })).toBe(1);
    for (const wrong of [{ target: -1 }, { target: '85' }, { startDate: 'x' }, { metricId: '' }, { endDate: undefined }])
      expect(restored('bodyGoal', { ...goal, ...wrong })).toBe(0);
    expect(restored('lastBodyGoal', { ...goal, finishedOn: '2027-01-01', reached: false })).toBe(1);
    expect(restored('lastBodyGoal', goal)).toBe(0);
    const past = { ...goal, id: 'a', finishedOn: '2027-01-01', reached: false, months: 3 };
    expect(restored('lastBodyGoal', past)).toBe(1);
    expect(restored('pastBodyGoals', [])).toBe(1);
    expect(restored('pastBodyGoals', [past, { ...past, id: 'thigh 2026-12-01', months: undefined }])).toBe(1);
    for (const wrong of [null, past, [goal], [{ ...past, id: undefined }], [{ ...past, months: 5 }], [past, { ...past, target: null }], Array(5001).fill(past)])
      expect(restored('pastBodyGoals', wrong)).toBe(0);
    expect(restored('bodyMonths', 6)).toBe(1);
    expect(restored('bodyMonths', 5)).toBe(0);
    expect(restored('bodyReminders', { measurements: 2, photos: null })).toBe(1);
    expect(restored('bodyReminders', { measurements: 3, photos: 4 })).toBe(0);
  });

  it('a reset of the queue comes back, but only with proper values', () => {
    const restored = (value: unknown) => {
      json.tables.settings = [{ key: 'queueReset', value }];
      return parse().tables.settings;
    };
    const good = { from: 1_798_000_000_000, planId: 'p', weekday: 3 };
    expect(restored(good)).toEqual([{ key: 'queueReset', value: good }]);
    for (const bad of [null, 'x', {}, { ...good, from: -1 }, { ...good, from: '1' }, { ...good, planId: '' }, { ...good, weekday: 7 }, { ...good, weekday: null }])
      expect(restored(bad)).toEqual([]);
  });

  it('unknown settings are left out', () => {
    json.tables.settings!.push({ key: 'other', value: { a: 1 } }, { key: 'theme', value: '<script>' });
    expect(parse().tables.settings).toEqual([{ key: 'theme', value: 'dark' }]);
  });

  it('the goals of the weeks are restored, but only with proper values', () => {
    const goals = [{ from: null, goal: 3 }, { from: '2027-01-04', goal: 4 }];
    const restored = (value: unknown) => {
      json.tables.settings = [{ key: 'weekGoals', value }];
      return parse().tables.settings;
    };
    expect(restored(goals)).toEqual([{ key: 'weekGoals', value: goals }]);
    for (const bad of [null, 'x', [{ from: null, goal: 8 }], [{ from: 'today', goal: 1 }], [{ goal: 1 }], Array(5001).fill(goals[0])])
      expect(restored(bad)).toEqual([]);
    json.tables.settings = [{ key: 'constructor', value: 1 }];
    expect(parse().tables.settings).toEqual([]);
  });

  it('what is on the chart is restored, but only with proper values', () => {
    const restored = (value: unknown) => {
      json.tables.settings = [{ key: 'exerciseChart', value }];
      return parse().tables.settings;
    };
    for (const good of [{ months: 1, exerciseId: null }, { months: 6, exerciseId: null }, { months: 12, exerciseId: 'e1' }])
      expect(restored(good)).toEqual([{ key: 'exerciseChart', value: good }]);
    for (const bad of [null, 3, [], {}, { months: 5, exerciseId: null }, { months: 3 }, { months: 3, exerciseId: '' }, { months: 3, exerciseId: { a: 1 } }])
      expect(restored(bad)).toEqual([]);
    for (const [value, count] of [[1, 1], [6, 1], [12, 0], ['3', 0], [null, 0]]) {
      json.tables.settings = [{ key: 'calendarMonths', value }];
      expect(parse().tables.settings).toHaveLength(count as number);
    }
  });

  it('text that looks like code stays plain text', () => {
    json.tables.plans![0]!.name = '<img src=x onerror=alert(1)>';
    expect(parse().tables.plans![0]!.name).toBe('<img src=x onerror=alert(1)>');
  });

  it('photos compressed again (a backup unpacked and packed by hand) still work', async () => {
    const again = zipSync(files, { level: 9 });
    expect(parseBackup(again, db.verno).counts.photos).toBe(1);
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

describe('deleting all data', () => {
  it('empties every table; only the built-in measurements are left, as on the first launch', async () => {
    await seed(db);
    expect(await db.sets.count()).toBeGreaterThan(0);
    expect(await db.photos.count()).toBeGreaterThan(0);
    await resetAll(db);
    for (const table of db.tables) if (table.name !== 'metrics') expect(await table.count(), table.name).toBe(0);
    const fresh = new GymDB(`backup-${n++}`);
    expect(await db.metrics.toArray()).toEqual(await fresh.metrics.toArray());
    expect(await db.metrics.count()).toBe(BUILTIN_METRICS.length);
    await fresh.delete();
  });

  it('if anything fails, nothing is deleted', async () => {
    await seed(db);
    const before = await db.sets.count();
    const fail = () => {
      throw new Error('disk');
    };
    db.metrics.hook('creating', fail);
    await expect(resetAll(db)).rejects.toThrow();
    db.metrics.hook('creating').unsubscribe(fail);
    expect(await db.sets.count()).toBe(before);
    expect(await db.plans.count()).toBeGreaterThan(0);
  });
});
