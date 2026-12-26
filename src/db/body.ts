import type { GymDB } from './db';
import { newId } from './db';
import type { Metric, Photo } from './types';
import { measurementId } from '../domain/progress';
import { nameKey } from '../import/planMarkdown';

/* Body weight, circumferences and progress photos (spec §4 Postępy). */

/** Saves a value for a metric on a date; a second value on the same date replaces the first. */
export async function saveMeasurement(db: GymDB, metricId: string, date: string, value: number): Promise<void> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Zła data');
  if (!Number.isFinite(value) || value <= 0) throw new Error('Wartość musi być większa od 0');
  if (!(await db.metrics.get(metricId))) throw new Error('Nie ma takiego pomiaru');
  await db.measurements.put({ id: measurementId(metricId, date), metricId, date, value });
}

export async function deleteMeasurement(db: GymDB, id: string): Promise<void> {
  await db.measurements.delete(id);
}

/** A user-defined circumference or other measurement. */
export async function createMetric(db: GymDB, name: string, unit: Metric['unit'] = 'cm'): Promise<Metric> {
  return db.transaction('rw', db.metrics, async () => {
    const n = name.trim();
    if (!n) throw new Error('Podaj nazwę pomiaru');
    const all = await db.metrics.toArray();
    if (all.some((m) => !m.archived && nameKey(m.name) === nameKey(n))) throw new Error('Taki pomiar już istnieje');
    const metric: Metric = {
      id: newId(),
      name: n,
      unit,
      builtin: false,
      archived: false,
      order: Math.max(0, ...all.map((m) => m.order)) + 1,
    };
    await db.metrics.add(metric);
    return metric;
  });
}

/** Hides a metric; its past values are kept (and come back if restored). */
export async function archiveMetric(db: GymDB, id: string): Promise<void> {
  await db.metrics.update(id, { archived: true });
}

export type PhotoInput = Omit<Photo, 'id'>;

export async function addPhoto(db: GymDB, input: PhotoInput): Promise<Photo> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new Error('Zła data');
  const photo: Photo = { id: newId(), ...input };
  await db.photos.add(photo);
  return photo;
}

export async function deletePhoto(db: GymDB, id: string): Promise<void> {
  await db.photos.delete(id);
}

export async function setPhotoDate(db: GymDB, id: string, date: string): Promise<void> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Zła data');
  await db.photos.update(id, { date });
}
