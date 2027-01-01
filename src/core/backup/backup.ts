import { strFromU8, strToU8, zipSync, type Zippable } from 'fflate';
import type { GymDB } from '../db/db';
import { bodyToV3, planToV2 } from '../db/migrations';
import type { Measurement, Metric, Photo } from '../db/types';
import { UserError } from '../domain/errors';
import { findWrongField, isJpeg, isKnownSetting, isTime, type TableName } from './checkRows';
import { openZip, ZipTooBig } from './readZip';

/*
 * Backup (spec §11): one .zip with everything — `backup.json` (all tables) and the photos as
 * JPEG files. Restoring replaces all data, so after "export → wipe → import" the app looks
 * exactly as before. The file never leaves the phone unless the user moves it.
 */

export const BACKUP_FORMAT = 'gym-app-backup';
export const BACKUP_VERSION = 1;
export const LAST_EXPORT_KEY = 'lastExportAt';

/** Every table is in the backup. A unit test checks this list against the database. */
export const TABLES = [
  'exercises',
  'plans',
  'sessions',
  'sets',
  'activities',
  'activityChecks',
  'metrics',
  'measurements',
  'photos',
  'settings',
] as const satisfies readonly TableName[];

const MB = 1_048_576;
/**
 * Largest backup the app makes or reads: years of photos (one is about 0.6 MB). Without limits
 * a wrong or harmful file could use up the phone's memory.
 */
export const MAX_BACKUP_BYTES = 500 * MB;
/** All data without photos, unpacked. */
export const MAX_DATA_BYTES = 20 * MB;
const MAX_PHOTO_BYTES = 10 * MB;
const MAX_FILES = 20_000;

type PhotoMeta = Omit<Photo, 'image' | 'thumb'>;
type Rows = Record<TableName, Record<string, unknown>[]>;

interface BackupJson {
  format: typeof BACKUP_FORMAT;
  version: number;
  /** Dexie schema version of the app that made it. */
  schemaVersion: number;
  exportedAt: number;
  tables: Rows;
}

const photoFile = (id: string, kind: 'image' | 'thumb') => `photos/${id}${kind === 'thumb' ? '.thumb' : ''}.jpg`;

export function backupFileName(now: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `trening-kopia-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.zip`;
}

/** Builds the backup zip from one consistent snapshot of the database. */
export async function createBackup(db: GymDB, now = Date.now()): Promise<Uint8Array> {
  const tables = {} as Rows;
  const files: Zippable = {};
  await db.transaction('r', db.tables, async () => {
    for (const name of TABLES) {
      const rows = (await db.table(name).toArray()) as Record<string, unknown>[];
      if (name === 'photos') {
        tables.photos = (rows as unknown as Photo[]).map(({ image, thumb, ...meta }) => {
          // JPEG is already compressed: store as-is (level 0) — faster, same size.
          files[photoFile(meta.id, 'image')] = [new Uint8Array(image), { level: 0 }];
          files[photoFile(meta.id, 'thumb')] = [new Uint8Array(thumb), { level: 0 }];
          return meta as unknown as Record<string, unknown>;
        });
      } else {
        tables[name] = rows;
      }
    }
  });
  const json: BackupJson = { format: BACKUP_FORMAT, version: BACKUP_VERSION, schemaVersion: db.verno, exportedAt: now, tables };
  const data = strToU8(JSON.stringify(json));
  files['backup.json'] = [data, { level: 6 }];
  const zip = zipSync(files);
  // Never hand out a backup that could not be read back.
  if (zip.length > MAX_BACKUP_BYTES || data.length > MAX_DATA_BYTES || Object.keys(files).length > MAX_FILES)
    throw new BackupError(`Kopia byłaby za duża (${mb(zip.length)}). Usuń część starszych zdjęć i spróbuj ponownie.`);
  return zip;
}

// --- Reading and validating -------------------------------------------------------------------

export class BackupError extends UserError {}

const mb = (bytes: number) => `${Math.ceil(bytes / MB)} MB`;

/** Call before reading a chosen file into memory. */
export function checkBackupSize(bytes: number): void {
  if (bytes > MAX_BACKUP_BYTES)
    throw new BackupError(`Plik jest za duży (${mb(bytes)}). Kopia może mieć najwyżej ${mb(MAX_BACKUP_BYTES)}.`);
}

/** Problems with the .zip itself as messages for the user. */
function zipStep<T>(step: () => T): T {
  try {
    return step();
  } catch (e) {
    throw new BackupError(
      e instanceof ZipTooBig
        ? 'Plik zawiera za dużo danych — to nie jest kopia z tej aplikacji.'
        : 'To nie jest plik kopii (nie da się otworzyć archiwum .zip) albo jest uszkodzony.',
    );
  }
}

export interface ParsedBackup {
  exportedAt: number;
  tables: Rows;
  photoBytes: Map<string, { image: ArrayBuffer; thumb: ArrayBuffer }>;
  counts: { sessions: number; sets: number; photos: number; measurements: number; plans: number; exercises: number };
}

/** Reads and checks a backup. Throws BackupError with a Polish message if anything is off. */
export function parseBackup(bytes: Uint8Array, appSchemaVersion: number): ParsedBackup {
  checkBackupSize(bytes.length);
  const zip = zipStep(() => openZip(bytes, { maxFiles: MAX_FILES, maxTotal: MAX_BACKUP_BYTES + MAX_DATA_BYTES }));
  const jsonBytes = zipStep(() => zip.read('backup.json', MAX_DATA_BYTES));
  if (!jsonBytes) throw new BackupError('W pliku brakuje backup.json — to nie jest kopia z tej aplikacji.');
  let json: BackupJson;
  try {
    json = JSON.parse(strFromU8(jsonBytes)) as BackupJson;
  } catch {
    throw new BackupError('Plik kopii jest uszkodzony (backup.json).');
  }
  if (json?.format !== BACKUP_FORMAT) throw new BackupError('To nie jest kopia z tej aplikacji.');
  if (typeof json.version !== 'number' || typeof json.schemaVersion !== 'number' || json.version > BACKUP_VERSION || json.schemaVersion > appSchemaVersion)
    throw new BackupError('Kopia pochodzi z nowszej wersji aplikacji. Zaktualizuj aplikację i spróbuj ponownie.');
  if (!isTime(json.exportedAt) || typeof json.tables !== 'object' || json.tables === null)
    throw new BackupError('Plik kopii jest uszkodzony.');

  for (const name of TABLES) {
    const rows = json.tables[name];
    if (!Array.isArray(rows)) throw new BackupError(`Plik kopii jest uszkodzony (brak tabeli ${name}).`);
    rows.forEach((row, i) => {
      if (typeof row !== 'object' || row === null) throw new BackupError(`Plik kopii jest uszkodzony (${name}, wiersz ${i + 1}).`);
      // Made before plans could have several days.
      if (name === 'plans' && json.schemaVersion < 2) planToV2(row);
      const field = findWrongField(name, row);
      if (field) throw new BackupError(`Plik kopii jest uszkodzony (${name}, wiersz ${i + 1}, pole ${field}).`);
    });
  }

  // Made when there still were „Ramię” and „Klatka”.
  if (json.schemaVersion < 3)
    Object.assign(json.tables, bodyToV3(json.tables.metrics as unknown as Metric[], json.tables.measurements as unknown as Measurement[]));

  // Only settings the app knows, with a proper value; a backup without some of them is fine.
  json.tables.settings = json.tables.settings.filter(isKnownSetting);

  const photoBytes = new Map<string, { image: ArrayBuffer; thumb: ArrayBuffer }>();
  for (const p of json.tables.photos as unknown as PhotoMeta[]) {
    const image = zipStep(() => zip.read(photoFile(p.id, 'image'), MAX_PHOTO_BYTES));
    const thumb = zipStep(() => zip.read(photoFile(p.id, 'thumb'), MAX_PHOTO_BYTES));
    if (!image || !thumb) throw new BackupError(`W kopii brakuje pliku zdjęcia z ${p.date}.`);
    if (!isJpeg(image) || !isJpeg(thumb)) throw new BackupError(`Zdjęcie z ${p.date} w kopii jest uszkodzone.`);
    photoBytes.set(p.id, { image: image.buffer, thumb: thumb.buffer });
  }

  const t = json.tables;
  return {
    exportedAt: json.exportedAt,
    tables: t,
    photoBytes,
    counts: {
      sessions: t.sessions.filter((s) => s.status === 'done').length,
      sets: t.sets.length,
      photos: t.photos.length,
      measurements: t.measurements.length,
      plans: t.plans.length,
      exercises: t.exercises.length,
    },
  };
}

/** Replaces ALL data with the backup, in one transaction: either everything or nothing. */
export async function restoreBackup(db: GymDB, backup: ParsedBackup): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    for (const name of TABLES) {
      const table = db.table(name);
      await table.clear();
      let rows = backup.tables[name];
      if (name === 'photos') rows = rows.map((p) => ({ ...p, ...backup.photoBytes.get(p.id as string)! }));
      if (name === 'settings') rows = rows.filter((s) => s.key !== LAST_EXPORT_KEY);
      await table.bulkAdd(rows);
    }
    // The data now equals this backup, so it counts as the latest export.
    await db.settings.put({ key: LAST_EXPORT_KEY, value: backup.exportedAt });
  });
}

export async function markExported(db: GymDB, at = Date.now()): Promise<void> {
  await db.settings.put({ key: LAST_EXPORT_KEY, value: at });
}

// --- Reminder ---------------------------------------------------------------------------------

export const REMINDER_DAYS = 30;

/**
 * Spec §11: remind if the last export was more than 30 days ago. Never exported: remind once
 * the oldest data is more than 30 days old (no nagging on day one, no silent first month).
 */
export function backupReminderDue(lastExportAt: number | null, oldestDataAt: number | null, now: number): boolean {
  const limit = REMINDER_DAYS * 86_400_000;
  if (lastExportAt !== null) return now - lastExportAt > limit;
  return oldestDataAt !== null && now - oldestDataAt > limit;
}

/** Timestamp of the oldest user data (workouts, measurements, photos), or null if none. */
export async function oldestDataAt(db: GymDB): Promise<number | null> {
  const [session, measurement, photo] = await Promise.all([
    db.sessions.orderBy('startedAt').first(),
    db.measurements.toArray().then((all) => all.map((m) => m.date).sort()[0]),
    db.photos.orderBy('date').first(),
  ]);
  const fromKey = (k: string) => {
    const [y, m, d] = k.split('-').map(Number) as [number, number, number];
    return new Date(y, m - 1, d).getTime();
  };
  const all = [session?.startedAt, measurement ? fromKey(measurement) : undefined, photo ? fromKey(photo.date) : undefined];
  const times = all.filter((t): t is number => t !== undefined);
  return times.length ? Math.min(...times) : null;
}
