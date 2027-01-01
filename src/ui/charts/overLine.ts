import type { Box, Spot } from './goalScale';
import { linear } from './scale';

/** Between the line and the bubble: the ring of the chosen dot and some air. */
const AWAY = 13;
/** How far the bubble may reach past the sides of the chart; it stays inside the card. */
const OUT = 8;

/** How much smaller a bubble has to be to fit inside the card: 1 when it fits. */
export const fitting = (width: number, chartWidth: number): number => Math.min(1, (chartWidth + 2 * OUT) / Math.max(width, 1));

/** The highest place of the line between two places, also where it has no points. */
function topOf(line: Spot[], left: number, right: number): number {
  let top = Infinity;
  for (const [i, b] of line.entries()) {
    if (b.x >= left && b.x <= right) top = Math.min(top, b.y);
    const a = line[i - 1];
    if (!a || a.x === b.x) continue;
    for (const x of [left, right]) if (a.x < x && x < b.x) top = Math.min(top, linear(a.x, b.x, a.y, b.y)(x));
  }
  return top;
}

/**
 * The top left corner of a bubble of any height: always over the line, never on it. It may go out of
 * the chart at the top, over what is above, so a low chart has room for many sets.
 */
export function overLine(point: Spot, line: Spot[], { width, height }: Pick<Box, 'width' | 'height'>, chartWidth: number): Spot {
  const x = Math.max(-OUT, Math.min(point.x - width / 2, chartWidth + OUT - width));
  const top = Math.min(point.y, topOf(line, x - AWAY / 2, x + width + AWAY / 2));
  return { x, y: top - AWAY - height };
}
