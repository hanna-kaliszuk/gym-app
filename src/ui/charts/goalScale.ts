import { linear } from './scale';
import { T } from '../texts';

/* Where things are on the chart of the goal, in px. Apart from the drawing, so that it can be tested. */

export interface Spot {
  x: number;
  y: number;
}

export interface Box extends Spot {
  width: number;
  height: number;
}

export const touch = (a: Box, b: Box): boolean => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

const STEPS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100];

/** Round values for the scale, at most five; the target is left out, as it has its own label. */
export function goalTicks(min: number, max: number, target: number, height: number): number[] {
  const step = STEPS.find((s) => (max - min) / s <= 4) ?? 200;
  const px = height / (max - min || 1);
  const ticks: number[] = [];
  for (let n = Math.ceil(min / step - 1e-9); n * step <= max + 1e-9; n++) {
    const value = Math.round(n * step * 10) / 10;
    if (Math.abs(value - target) * px >= 14) ticks.push(value);
  }
  return ticks;
}

export interface TimeMark {
  date: Date;
  /** The first one is where the line starts. */
  first: boolean;
  text: string;
}

const MONTH = new Intl.DateTimeFormat(T.locale, { month: 'short' });
const DAY = new Intl.DateTimeFormat(T.locale, { day: 'numeric', month: 'short' });
/** Room for "sty 2027". */
const NAME_ROOM = 58;
const FEW_DAYS = 75;
const DAY_MS = 86_400_000;

/** Names under the chart: of months, every few of them if they would not fit; for a short time, of days. */
export function timeMarks(from: Date, to: Date, width: number): TimeMark[] {
  const days = Math.max(1, Math.round((to.getTime() - from.getTime()) / DAY_MS));
  const marks: TimeMark[] = [];
  if (days < FEW_DAYS) {
    const every = [1, 2, 7, 14, 21, 28].find((d) => (d / days) * width >= NAME_ROOM) ?? 35;
    for (let n = 0; n <= days; n += every) {
      const date = new Date(from.getFullYear(), from.getMonth(), from.getDate() + n, 12);
      marks.push({ date, first: n === 0, text: DAY.format(date) });
    }
    return marks;
  }
  const every = [1, 2, 3, 4, 6, 12, 24].find((m) => ((m * 30.4) / days) * width >= NAME_ROOM) ?? 60;
  // At the end of a month the line belongs to the next one; also when its name would touch the one after it.
  const next = new Date(from.getFullYear(), from.getMonth() + 1, 1);
  const second = new Date(from.getFullYear(), from.getMonth() + every, 1);
  const room = ((second.getTime() - from.getTime()) / DAY_MS / days) * width;
  const start = (next.getTime() - from.getTime()) / DAY_MS <= 10 || room < NAME_ROOM ? next : new Date(from.getFullYear(), from.getMonth(), 1);
  let year = start.getFullYear();
  for (let n = 0; ; n += every) {
    const date = new Date(start.getFullYear(), start.getMonth() + n, 1);
    if (date > to) return marks;
    marks.push({ date, first: n === 0, text: date.getFullYear() === year ? MONTH.format(date) : `${MONTH.format(date)} ${date.getFullYear()}` });
    year = date.getFullYear();
  }
}

export const BUBBLE = { width: 116, height: 66 };
const EDGE = 10;
const AWAY = 18;

/** Heights of the line between two places, also where it has no points. */
function lineBetween(line: Spot[], left: number, right: number): number[] {
  const ys = line.filter((p) => p.x >= left && p.x <= right).map((p) => p.y);
  for (const [i, b] of line.entries()) {
    const a = line[i - 1];
    if (!a || a.x === b.x) continue;
    for (const x of [left, right]) if (a.x < x && x < b.x) ys.push(linear(a.x, b.x, a.y, b.y)(x));
  }
  return ys;
}

/** The latest measurement has a dot of this size, also at the end of the line. */
const DOT = 10;

/** The first of the `places` that is not on the line; when all are, the first one. */
export const clearOf = (line: Spot[], places: [Box, ...Box[]]): Box =>
  places.find((b) => {
    const ys = lineBetween(line, b.x - DOT, b.x + b.width + DOT);
    return ys.length === 0 || Math.max(...ys) < b.y - DOT || Math.min(...ys) > b.y + b.height + DOT;
  }) ?? places[0];

/**
 * The top left corner of the bubble: over the point (with `under`, under it), never on the line.
 * When there is no room it moves to a side, then to the other side of the line. What is in `avoid`
 * stays uncovered as long as there is any other place.
 */
export function bubblePlace(point: Spot, line: Spot[], { width, bottom, under, avoid = [] }: { width: number; bottom: number; under: boolean; avoid?: Box[] }): Spot {
  const sides = [0.5, 0.88, 0.12].map((part) => {
    const x = Math.min(Math.max(point.x - BUBBLE.width * part, EDGE), width - BUBBLE.width - EDGE);
    const ys = [...lineBetween(line, x - 12, x + BUBBLE.width + 12), point.y];
    return { over: { x, y: Math.min(...ys) - BUBBLE.height - AWAY }, under: { x, y: Math.max(...ys) + AWAY } };
  });
  const over = sides.map((s) => s.over).filter((s) => s.y >= EDGE);
  const below = sides.map((s) => s.under).filter((s) => s.y + BUBBLE.height <= bottom - 4);
  const places = under ? [...below, ...over] : [...over, ...below];
  const best = places.find((s) => !avoid.some((a) => touch({ ...s, ...BUBBLE }, a))) ?? places[0];
  return best ?? { x: sides[0]!.over.x, y: EDGE };
}
