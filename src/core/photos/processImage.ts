import { UserError } from '../domain/errors';

/**
 * Progress-photo processing (spec decision 11): scale to ≤ 2000 px JPEG plus a 400 px
 * thumbnail. Re-encoding through a canvas also drops all metadata (EXIF, incl. GPS location),
 * so photos never carry where they were taken. Browser-only.
 */

export const MAX_SIDE = 2000;
export const THUMB_SIDE = 400;
const QUALITY = 0.85;

/** Size that fits within `max` on the longer side, keeping the aspect ratio; never upscales. */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export interface ProcessedPhoto {
  mime: string;
  image: ArrayBuffer;
  thumb: ArrayBuffer;
  width: number;
  height: number;
}

async function decode(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    try {
      // Applies the EXIF rotation, so portrait photos stay upright.
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      /* fall through to <img> (e.g. formats createImageBitmap can't read) */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function encode(source: CanvasImageSource, w: number, h: number): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new UserError('Brak obsługi obrazów');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, w, h);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new UserError('Nie udało się zapisać zdjęcia'))), 'image/jpeg', QUALITY),
  );
}

export async function processPhoto(file: Blob): Promise<ProcessedPhoto> {
  let image: ImageBitmap | HTMLImageElement;
  try {
    image = await decode(file);
  } catch {
    throw new UserError('Nie udało się odczytać zdjęcia');
  }
  const srcW = 'naturalWidth' in image ? image.naturalWidth : image.width;
  const srcH = 'naturalHeight' in image ? image.naturalHeight : image.height;
  const full = fitWithin(srcW, srcH, MAX_SIDE);
  const small = fitWithin(srcW, srcH, THUMB_SIDE);
  try {
    const [big, thumb] = await Promise.all([encode(image, full.width, full.height), encode(image, small.width, small.height)]);
    return {
      mime: 'image/jpeg',
      image: await big.arrayBuffer(),
      thumb: await thumb.arrayBuffer(),
      width: full.width,
      height: full.height,
    };
  } finally {
    if ('close' in image) image.close();
  }
}
