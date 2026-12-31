import type { GymDB } from './db';
import { newId } from './db';
import { recheckGoal } from './bodyGoal';
import type { Photo, PhotoPose } from './types';
import { measurementId } from '../domain/progress';

/* Body weight, circumferences and progress photos (spec §4 Postępy). */

/** Saves values of one day by metric id, together: a number replaces the one from that day, null takes it away. */
export async function saveDay(db: GymDB, date: string, values: Record<string, number | null>): Promise<void> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Zła data');
  await db.transaction('rw', [db.measurements, db.metrics, db.settings], async () => {
    for (const [metricId, value] of Object.entries(values)) {
      const id = measurementId(metricId, date);
      if (value === null) {
        await db.measurements.delete(id);
        continue;
      }
      if (!Number.isFinite(value) || value <= 0) throw new Error('Wartość musi być większa od 0');
      if (!(await db.metrics.get(metricId))) throw new Error('Nie ma takiego pomiaru');
      await db.measurements.put({ id, metricId, date, value });
    }
    await recheckGoal(db);
  });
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

const POSES: PhotoPose[] = ['front', 'side', 'back'];

/** Changes a photo's date and/or pose. */
export async function updatePhoto(db: GymDB, id: string, changes: { date?: string; pose?: PhotoPose }): Promise<void> {
  if (changes.date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(changes.date)) throw new Error('Zła data');
  if (changes.pose !== undefined && !POSES.includes(changes.pose)) throw new Error('Złe ujęcie');
  const n = await db.photos.update(id, changes);
  if (n === 0 && !(await db.photos.get(id))) throw new Error('Nie ma takiego zdjęcia');
}

/** Swaps the picture itself (e.g. a better shot), keeping the photo's date and pose. */
export async function replacePhotoImage(
  db: GymDB,
  id: string,
  image: Pick<Photo, 'mime' | 'image' | 'thumb' | 'width' | 'height'>,
): Promise<void> {
  await db.transaction('rw', db.photos, async () => {
    const photo = await db.photos.get(id);
    if (!photo) throw new Error('Nie ma takiego zdjęcia');
    await db.photos.put({ ...photo, ...image, rev: (photo.rev ?? 0) + 1 });
  });
}
