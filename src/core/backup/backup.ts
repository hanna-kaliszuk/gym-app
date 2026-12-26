import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import type { GymDB } from '../db/db';
import { planToV2 } from '../db/migrations';
import type { Photo } from '../db/types';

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
] as const;
type TableName = (typeof TABLES)[number];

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
  files['backup.json'] = [strToU8(JSON.stringify(json)), { level: 6 }];
  return zipSync(files);
}

// --- Reading and validating -------------------------------------------------------------------

export class BackupError extends Error {}

type FieldType = 'string' | 'number' | 'boolean' | 'array' | 'nullable-number';
/** Fields the app relies on, per table. A row missing one would break screens, so it is refused. */
const REQUIRED: Record<TableName, Record<string, FieldType>> = {
  exercises: { id: 'string', name: 'string', type: 'string', lower: 'number', upper: 'number', increment: 'number', archived: 'boolean' },
  plans: { id: 'string', name: 'string', weekdays: 'array', items: 'array' },
  sessions: { id: 'string', planName: 'string', status: 'string', startedAt: 'number', exercises: 'array' },
  sets: { id: 'string', sessionId: 'string', exerciseId: 'string', idx: 'number', endedAt: 'number', load: 'nullable-number', value: 'number' },
  activities: { id: 'string', name: 'string', weekdays: 'array', archived: 'boolean' },
  activityChecks: { activityId: 'string', date: 'string' },
  metrics: { id: 'string', name: 'string', unit: 'string', order: 'number' },
  measurements: { id: 'string', metricId: 'string', date: 'string', value: 'number' },
  photos: { id: 'string', date: 'string', pose: 'string', mime: 'string', width: 'number', height: 'number' },
  settings: { key: 'string' },
};

function hasType(v: unknown, t: FieldType): boolean {
  if (t === 'array') return Array.isArray(v);
  if (t === 'nullable-number') return v === null || (typeof v === 'number' && Number.isFinite(v));
  if (t === 'number') return typeof v === 'number' && Number.isFinite(v);
  return typeof v === t;
}

export interface ParsedBackup {
  exportedAt: number;
  tables: Rows;
  photoBytes: Map<string, { image: ArrayBuffer; thumb: ArrayBuffer }>;
  counts: { sessions: number; sets: number; photos: number; measurements: number; plans: number; exercises: number };
}

const copy = (u: Uint8Array): ArrayBuffer => u.slice().buffer;

/** Reads and checks a backup. Throws BackupError with a Polish message if anything is off. */
export function parseBackup(bytes: Uint8Array, appSchemaVersion: number): ParsedBackup {
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(bytes);
  } catch {
    throw new BackupError('To nie jest plik kopii (nie da się otworzyć archiwum .zip).');
  }
  const jsonBytes = entries['backup.json'];
  if (!jsonBytes) throw new BackupError('W pliku brakuje backup.json — to nie jest kopia z tej aplikacji.');
  let json: BackupJson;
  try {
    json = JSON.parse(strFromU8(jsonBytes)) as BackupJson;
  } catch {
    throw new BackupError('Plik kopii jest uszkodzony (backup.json).');
  }
  if (json?.format !== BACKUP_FORMAT) throw new BackupError('To nie jest kopia z tej aplikacji.');
  if (typeof json.version !== 'number' || json.version > BACKUP_VERSION || json.schemaVersion > appSchemaVersion)
    throw new BackupError('Kopia pochodzi z nowszej wersji aplikacji. Zaktualizuj aplikację i spróbuj ponownie.');
  if (typeof json.exportedAt !== 'number' || typeof json.tables !== 'object' || json.tables === null)
    throw new BackupError('Plik kopii jest uszkodzony.');

  for (const name of TABLES) {
    const rows = json.tables[name];
    if (!Array.isArray(rows)) throw new BackupError(`Plik kopii jest uszkodzony (brak tabeli ${name}).`);
    rows.forEach((row, i) => {
      if (typeof row !== 'object' || row === null) throw new BackupError(`Plik kopii jest uszkodzony (${name}, wiersz ${i + 1}).`);
      // Made before plans could have several days.
      if (name === 'plans' && !(json.schemaVersion >= 2)) planToV2(row);
      for (const [field, type] of Object.entries(REQUIRED[name])) {
        if (!hasType(row[field], type))
          throw new BackupError(`Plik kopii jest uszkodzony (${name}, wiersz ${i + 1}, pole ${field}).`);
      }
    });
  }

  const photoBytes = new Map<string, { image: ArrayBuffer; thumb: ArrayBuffer }>();
  for (const p of json.tables.photos as unknown as PhotoMeta[]) {
    const image = entries[photoFile(p.id, 'image')];
    const thumb = entries[photoFile(p.id, 'thumb')];
    if (!image || !thumb) throw new BackupError(`W kopii brakuje pliku zdjęcia z ${p.date}.`);
    photoBytes.set(p.id, { image: copy(image), thumb: copy(thumb) });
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
