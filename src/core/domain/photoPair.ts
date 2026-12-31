import type { Photo, PhotoPose } from '../db/types';
import { nowVsThreeMonths } from './progress';

/* Two photos of one pose next to each other: the earlier one always on the left. */

type PhotoMeta = Pick<Photo, 'id' | 'date' | 'pose'>;

export type PairSide = 'left' | 'right';

/** Ids of the photos chosen to be compared. */
export type ChosenPair = Record<PairSide, string>;

export interface PhotoPair<P> {
  /** All photos of the pose, oldest first. */
  photos: P[];
  /** The only photo is on the left. */
  left: P | null;
  right: P | null;
  /** What the arrows under each photo lead to; null when there is nothing, or only the other photo. */
  steps: Record<PairSide, { earlier: ChosenPair | null; later: ChosenPair | null }>;
}

/** The chosen photos, or (nothing chosen, or one of them is gone) the latest and the one from about 3 months before. */
export function photoPair<P extends PhotoMeta>(all: P[], pose: PhotoPose, chosen?: ChosenPair | null): PhotoPair<P> {
  const photos = all.filter((p) => p.pose === pose).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const none = { earlier: null, later: null };
  if (photos.length < 2) return { photos, left: photos[0] ?? null, right: null, steps: { left: none, right: none } };

  const place = (id: string | undefined) => photos.findIndex((p) => p.id === id);
  let places = [place(chosen?.left), place(chosen?.right)];
  if (places.includes(-1) || places[0] === places[1]) {
    const usual = nowVsThreeMonths(photos, pose)!;
    places = [place(usual.before.id), place(usual.after.id)];
  }
  const [l, r] = places.sort((a, b) => a - b) as [number, number];
  const pair = (left: number, right: number): ChosenPair | null => (left >= 0 && right < photos.length && left < right ? { left: photos[left]!.id, right: photos[right]!.id } : null);
  return {
    photos,
    left: photos[l]!,
    right: photos[r]!,
    steps: { left: { earlier: pair(l - 1, r), later: pair(l + 1, r) }, right: { earlier: pair(l, r - 1), later: pair(l, r + 1) } },
  };
}

/** A photo from `date` in place of the one on `side`; past the other one they swap. null when there is none to change to. */
export function choosePhotoDay<P extends PhotoMeta>({ photos, left, right }: PhotoPair<P>, side: PairSide, date: string): ChosenPair | null {
  const other = side === 'left' ? right : left;
  const photo = photos.filter((p) => p.date === date && p.id !== other?.id).at(-1);
  if (!photo || !other) return null;
  return photos.indexOf(photo) < photos.indexOf(other) ? { left: photo.id, right: other.id } : { left: other.id, right: photo.id };
}

/** The last photo of a pose taken before a day: what a new one is lined up with. */
export function photoBefore<P extends PhotoMeta>(photos: P[], pose: PhotoPose, date: string): P | null {
  return photos.filter((p) => p.pose === pose && p.date < date).sort((a, b) => a.date.localeCompare(b.date)).at(-1) ?? null;
}
