import { useLiveQuery } from 'dexie-react-hooks';
import * as backup from '../backup/backup';
import { saveFile, type SaveResult } from '../backup/saveFile';
import { CURRENT, changesSince, type Release } from '../changelog';
import { db, requestPersistentStorage } from '../db/db';
import * as p from '../db/plans';
import { resetAll } from '../db/reset';
import type { Activity, Weekday } from '../db/types';
import { applyImport, buildImportPreview, type ImportPreview } from '../import/applyImport';
import { parsePlanMarkdown, type ParsedPlanFile } from '../import/planMarkdown';
import { checkForUpdate, registerServiceWorker } from '../pwa/serviceWorker';

/** Call once when the app starts: asks to keep the data; offline copy in the built app only. */
export function startCore(): void {
  void requestPersistentStorage();
  // In development an offline copy would serve stale code.
  if (import.meta.env.PROD) registerServiceWorker();
}

// --- Activities ----------------------------------------------------------------------------------

/** Activities in use, by first weekday then name. */
export function useActivities(): Activity[] | undefined {
  return useLiveQuery(async () =>
    (await db.activities.toArray())
      .filter((a) => !a.archived)
      .sort((a, b) => (a.weekdays[0] ?? 9) - (b.weekdays[0] ?? 9) || a.name.localeCompare(b.name)),
  );
}

export type { ActivityInput } from '../db/plans';

/** New (no id) or changed activity. Returns a Polish error, or null when saved. */
export async function saveActivity(input: p.ActivityInput, id?: string): Promise<string | null> {
  const error = p.validateActivity(input, await db.activities.toArray(), id);
  if (error) return error;
  if (id) await p.updateActivity(db, id, input);
  else await p.createActivity(db, input);
  return null;
}

/** A new one-off activity, ticked off today and on no other day. Returns a Polish error, or null. */
export const addOneOffActivity = (input: Omit<p.ActivityInput, 'weekdays'>) => p.createOneOffActivity(db, input, Date.now());

/** Removes a regular activity from all days (ticked ones stay in history), or a one-off one from today. */
export const deleteActivity = (id: string) => p.deleteActivity(db, id);
/** Off all days, but it can come back from the archive. */
export const archiveActivity = (id: string) => p.archiveActivity(db, id);
/** Throws with a Polish message if its name is taken by now. */
export const restoreActivity = (id: string) => p.restoreActivity(db, id);
/** Archived activities, by name. */
export function useArchivedActivities(): Activity[] | undefined {
  return useLiveQuery(async () => (await db.activities.toArray()).filter((a) => a.inArchive).sort((a, b) => a.name.localeCompare(b.name, 'pl')));
}

/** One day more for a regular activity. */
export const addActivityToDay = (id: string, day: Weekday) => p.addActivityToDay(db, id, day);

/** Its other days stay; from its only day it is deleted (ticked ones stay in history). */
export const removeActivityFromDay = (id: string, day: Weekday) => p.removeActivityFromDay(db, id, day);

// --- Theme -----------------------------------------------------------------------------------------

export type Theme = 'light' | 'dark';

/** Kept in the database so it is part of backups (the screen applies it itself). */
export async function saveTheme(theme: Theme): Promise<void> {
  await db.settings.put({ key: 'theme', value: theme });
}

// --- Plan from a .md file --------------------------------------------------------------------------

export interface PlanFile {
  fileName: string;
  parsed: ParsedPlanFile;
  /** What importing would change — nothing is changed until importPlan(). */
  preview: ImportPreview;
}

/** A plan is a few kilobytes of text, but notes and pictures around it can take much more. */
const MAX_PLAN_BYTES = 5 * 1_048_576;

export async function readPlanFile(file: File): Promise<PlanFile> {
  const parsed =
    file.size > MAX_PLAN_BYTES
      ? { ...parsePlanMarkdown(''), errors: [{ line: 1, message: 'Plik jest za duży. Plan może mieć najwyżej 5 MB.' }] }
      : parsePlanMarkdown(await file.text());
  const preview = buildImportPreview(parsed, {
    exercises: await db.exercises.toArray(),
    plans: await db.plans.toArray(),
    activities: await db.activities.toArray(),
  });
  return { fileName: file.name, parsed, preview };
}

/** Adds and updates by name; never deletes; history stays. */
export const importPlan = (file: PlanFile) => applyImport(db, file.parsed);

// --- Backup ----------------------------------------------------------------------------------------

export type { ParsedBackup } from '../backup/backup';

/** When the last backup was exported (ms), null if never. */
export function useLastExport(): number | null | undefined {
  return useLiveQuery(async () => ((await db.settings.get(backup.LAST_EXPORT_KEY))?.value as number | undefined) ?? null);
}

/**
 * Everything (data and photos) into one .zip, handed to the phone's share sheet (or
 * downloaded). `cancelled` = the user closed the sheet; then it does not count as a backup.
 */
export async function exportBackup(): Promise<{ outcome: SaveResult; sizeBytes: number }> {
  const now = new Date();
  const zip = await backup.createBackup(db, now.getTime());
  const outcome = await saveFile(zip, backup.backupFileName(now));
  if (outcome !== 'cancelled') await backup.markExported(db, now.getTime());
  return { outcome, sizeBytes: zip.byteLength };
}

/** Reads and checks a backup file without changing anything. Throws with a Polish message. */
export async function readBackupFile(file: File): Promise<backup.ParsedBackup> {
  try {
    backup.checkBackupSize(file.size);
    return backup.parseBackup(new Uint8Array(await file.arrayBuffer()), db.verno);
  } catch (e) {
    throw new Error(e instanceof backup.BackupError ? e.message : 'Nie udało się odczytać pliku.');
  }
}

/** Replaces ALL data with the backup's (all or nothing). Returns the backup's theme. */
export async function restoreFromBackup(parsed: backup.ParsedBackup): Promise<{ theme: Theme }> {
  await backup.restoreBackup(db, parsed);
  return { theme: parsed.tables.settings.find((s) => s.key === 'theme')?.value === 'dark' ? 'dark' : 'light' };
}

// --- Reset -----------------------------------------------------------------------------------------

/** Deletes ALL data for good (all or nothing); the app is as on the first launch. Ask first. */
export const resetAllData = () => resetAll(db);

// --- Updates ---------------------------------------------------------------------------------------

export { applyUpdate, useUpdateReady } from '../pwa/serviceWorker';
export type { Release } from '../changelog';

/** This app's version (newest changelog entry). */
export const APP_VERSION: Release = CURRENT;

export type UpdateStatus =
  | { kind: 'latest' }
  | { kind: 'available'; changes: Release[] }
  /** Announced but not completely published yet — try again in a few minutes. */
  | { kind: 'publishing' }
  | { kind: 'offline' }
  /** No offline copy (development, private mode) or the check failed. */
  | { kind: 'unsupported' };

/**
 * Asks the published app (its own address only) for a new version and downloads it.
 * When `available`, applyUpdate() switches to it.
 */
export async function checkForUpdates(): Promise<UpdateStatus> {
  try {
    const [info, result] = await Promise.all([
      fetch('./version.json', { cache: 'no-store' }).then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json() as Promise<{ version: string; changelog: Release[] }>;
      }),
      checkForUpdate(),
    ]);
    if (result === 'available') return { kind: 'available', changes: changesSince(info.changelog, CURRENT.version) };
    if (result === 'unsupported') return { kind: 'unsupported' };
    if (info.version !== CURRENT.version) return { kind: 'publishing' };
    return { kind: 'latest' };
  } catch {
    return { kind: navigator.onLine ? 'unsupported' : 'offline' };
  }
}
