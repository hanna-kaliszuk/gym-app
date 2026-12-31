import type { Spot } from './goalScale';

export const SMALL_BUBBLE = { width: 104, height: 52 };
/** Between the line and the bubble. */
const AWAY = 7;
/** How much worse a place over the names of the months or over the scale is, in px. */
const OVER_TEXT = 60;

/** Does the line come into this place, also between its points? */
function crosses(line: Spot[], left: number, top: number): boolean {
  return line.some((b, i) => {
    const a = line[i - 1] ?? b;
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / AWAY));
    for (let n = 0; n <= steps; n++) {
      const x = a.x + ((b.x - a.x) * n) / steps;
      const y = a.y + ((b.y - a.y) * n) / steps;
      if (x > left - AWAY && x < left + SMALL_BUBBLE.width + AWAY && y > top - AWAY && y < top + SMALL_BUBBLE.height + AWAY) return true;
    }
    return false;
  });
}

/**
 * The top left corner of the bubble in a low chart: the free place nearest to the point, never on the
 * line. When there is no room inside the chart (`right`, `bottom`) it may cover the names around it.
 */
export function freePlace(point: Spot, line: Spot[], { width, height, right, bottom }: { width: number; height: number; right: number; bottom: number }): Spot {
  let best: (Spot & { far: number }) | null = null;
  for (let x = 4; x <= width - SMALL_BUBBLE.width - 4; x += 4)
    for (let y = 0; y <= height - SMALL_BUBBLE.height; y += 4) {
      const far =
        Math.hypot((x + SMALL_BUBBLE.width / 2 - point.x) * 0.8, y + SMALL_BUBBLE.height / 2 - point.y) +
        (y + SMALL_BUBBLE.height > bottom ? OVER_TEXT : 0) +
        (x + SMALL_BUBBLE.width > right ? OVER_TEXT : 0);
      if ((!best || far < best.far) && !crosses(line, x, y)) best = { x, y, far };
    }
  return best ? { x: best.x, y: best.y } : { x: Math.min(Math.max(point.x - SMALL_BUBBLE.width / 2, 4), width - SMALL_BUBBLE.width - 4), y: 0 };
}
