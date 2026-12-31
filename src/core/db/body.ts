import type { GymDB } from './db';
import { newId } from './db';
import type { Photo, PhotoPose } from './types';
import { fitCrop, type PhotoCrop } from '../domain/photoCrop';
import { measurementId } from '../domain/progress';

/* Body weight, circumferences and progress photos (spec §4 Postępy). */

/** Saves values of one day by metric id, together: a number replaces the one from that day, null takes it away. */
export async function saveDay(db: GymDB, date: string, values: Record<string, number | null>): Promise<void> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Zła data');
  await db.transaction('rw', [db.measurements, db.metrics], async () => {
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
  });
}

/** The picture itself, already processed. */
export type Picture = Pick<Photo, 'mime' | 'image' | 'thumb' | 'width' | 'height'>;
export type PhotoInput = Omit<Photo, 'id'>;

const POSES: PhotoPose[] = ['front', 'side', 'back'];

function check({ date, pose }: { date?: string; pose?: PhotoPose }): void {
  if (date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Zła data');
  if (pose !== undefined && !POSES.includes(pose)) throw new Error('Złe ujęcie');
}

/** Several photos at once: all of them or none. */
export async function addPhotos(db: GymDB, inputs: PhotoInput[]): Promise<Photo[]> {
  inputs.forEach(check);
  const photos = inputs.map((input): Photo => ({ id: newId(), ...input, ...(input.crop && { crop: fitCrop(input, input.crop) }) }));
  await db.photos.bulkAdd(photos);
  return photos;
}

export const addPhoto = async (db: GymDB, input: PhotoInput): Promise<Photo> => (await addPhotos(db, [input]))[0]!;

export async function deletePhoto(db: GymDB, id: string): Promise<void> {
  await db.photos.delete(id);
}

export interface PhotoChanges {
  date?: string;
  pose?: PhotoPose;
  crop?: PhotoCrop;
  /** Another picture in its place. The old crop goes with the old one. */
  picture?: Picture;
}

/** Changes a photo, everything together. */
export async function updatePhoto(db: GymDB, id: string, { picture, crop, ...changes }: PhotoChanges): Promise<void> {
  check(changes);
  await db.transaction('rw', db.photos, async () => {
    const before = await db.photos.get(id);
    if (!before) throw new Error('Nie ma takiego zdjęcia');
    const photo: Photo = { ...before, ...changes };
    if (picture) {
      Object.assign(photo, picture, { rev: (before.rev ?? 0) + 1 });
      delete photo.crop;
    }
    if (crop) photo.crop = fitCrop(photo, crop);
    await db.photos.put(photo);
  });
}
