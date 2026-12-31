/*
 * Which part of a progress photo is shown. The picture itself is never cut: only the middle of the
 * shown part and the enlargement are saved, so the crop can always be changed.
 */

/** Width / height of the frame in which photos are compared. */
export const PHOTO_FRAME = 1 / 2;

export const MAX_ZOOM = 4;

export interface PhotoCrop {
  /** Middle of the shown part: 0–1 of the width and of the height of the picture. */
  x: number;
  y: number;
  /** 1 = as much of the picture as fits when the frame is filled. */
  zoom: number;
}

export interface PictureSize {
  width: number;
  height: number;
}

/** A part of the picture, in fractions of its width and height. */
export interface PhotoPart {
  left: number;
  top: number;
  width: number;
  height: number;
}

export const MIDDLE: PhotoCrop = { x: 0.5, y: 0.5, zoom: 1 };

const between = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

function partSize({ width, height }: PictureSize, zoom: number): { width: number; height: number } {
  const ratio = width / height;
  const whole = ratio > PHOTO_FRAME ? { width: PHOTO_FRAME / ratio, height: 1 } : { width: 1, height: ratio / PHOTO_FRAME };
  return { width: whole.width / zoom, height: whole.height / zoom };
}

/** The nearest crop that fills the whole frame, without empty edges. */
export function fitCrop(size: PictureSize, crop: PhotoCrop): PhotoCrop {
  const zoom = between(crop.zoom, 1, MAX_ZOOM);
  const part = partSize(size, zoom);
  return { x: between(crop.x, part.width / 2, 1 - part.width / 2), y: between(crop.y, part.height / 2, 1 - part.height / 2), zoom };
}

/** What the frame shows; without a crop the middle. */
export function shownPart(size: PictureSize, crop: PhotoCrop = MIDDLE): PhotoPart {
  const { x, y, zoom } = fitCrop(size, crop);
  const part = partSize(size, zoom);
  return { left: x - part.width / 2, top: y - part.height / 2, ...part };
}

/** The picture dragged by a part of the frame's width and height (right and down are positive). */
export function dragCrop(size: PictureSize, crop: PhotoCrop, dx: number, dy: number): PhotoCrop {
  const from = fitCrop(size, crop);
  const part = partSize(size, from.zoom);
  return fitCrop(size, { ...from, x: from.x - dx * part.width, y: from.y - dy * part.height });
}

/** Enlarged `by` times; the place under the fingers (`at`: 0–1 of the frame) stays where it is. */
export function zoomCrop(size: PictureSize, crop: PhotoCrop, by: number, at = { x: 0.5, y: 0.5 }): PhotoCrop {
  const from = fitCrop(size, crop);
  const zoom = between(from.zoom * by, 1, MAX_ZOOM);
  const [before, after] = [partSize(size, from.zoom), partSize(size, zoom)];
  return fitCrop(size, { x: from.x + (at.x - 0.5) * (before.width - after.width), y: from.y + (at.y - 0.5) * (before.height - after.height), zoom });
}
