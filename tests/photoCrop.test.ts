import { describe, expect, it } from 'vitest';
import { dragCrop, fitCrop, MAX_ZOOM, MIDDLE, PHOTO_FRAME, shownPart, zoomCrop } from '../src/core/domain/photoCrop';

const portrait = { width: 1500, height: 2000 };
const landscape = { width: 2000, height: 1500 };
const narrow = { width: 500, height: 2000 };

describe('crop of a photo', () => {
  it('without a crop: the middle, the whole height or the whole width', () => {
    const p = shownPart(portrait);
    expect(p.width).toBeCloseTo(2 / 3);
    expect(p.left).toBeCloseTo(1 / 6);
    expect([p.top, p.height]).toEqual([0, 1]);
    expect(shownPart(narrow)).toEqual({ left: 0, width: 1, top: 0.25, height: 0.5 });
  });

  it.each([portrait, landscape, narrow])('the part always has the proportions of the frame and stays inside %j', (size) => {
    for (const crop of [MIDDLE, { x: 0, y: 0, zoom: 1.7 }, { x: 5, y: -5, zoom: 3 }, { x: 1, y: 1, zoom: 100 }]) {
      const p = shownPart(size, crop);
      expect((p.width * size.width) / (p.height * size.height)).toBeCloseTo(PHOTO_FRAME);
      expect(Math.min(p.left, p.top)).toBeGreaterThanOrEqual(-1e-9);
      expect(Math.max(p.left + p.width, p.top + p.height)).toBeLessThanOrEqual(1 + 1e-9);
    }
  });

  it('dragging moves the picture with the finger and stops at its edge', () => {
    const moved = dragCrop(portrait, MIDDLE, 0.1, 0.3);
    expect(moved.x).toBeCloseTo(0.5 - 0.1 * (2 / 3));
    expect(moved.y).toBe(0.5); // the whole height is shown: nowhere to go
    expect(shownPart(portrait, dragCrop(portrait, MIDDLE, 9, 0)).left).toBeCloseTo(0);
    expect(dragCrop(portrait, { x: 0.5, y: 0.5, zoom: 2 }, 0, 0.1).y).toBeCloseTo(0.45);
  });

  it('enlarging keeps the place under the fingers, within limits', () => {
    const at = { x: 0.25, y: 0.75 };
    const place = (c = MIDDLE) => {
      const p = shownPart(portrait, c);
      return [p.left + at.x * p.width, p.top + at.y * p.height];
    };
    const [x, y] = place();
    const after = place(zoomCrop(portrait, MIDDLE, 2, at));
    expect(after[0]).toBeCloseTo(x!);
    expect(after[1]).toBeCloseTo(y!);
    expect(zoomCrop(portrait, MIDDLE, 100).zoom).toBe(MAX_ZOOM);
    expect(zoomCrop(portrait, { x: 0.5, y: 0.1, zoom: 3 }, 0.01)).toEqual({ x: 0.5, y: 0.5, zoom: 1 });
  });

  it('a crop out of range is brought back', () => {
    expect(fitCrop(narrow, { x: 0, y: 0, zoom: 0 })).toEqual({ x: 0.5, y: 0.25, zoom: 1 });
  });
});
