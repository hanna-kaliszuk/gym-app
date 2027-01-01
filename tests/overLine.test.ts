import { describe, expect, it } from 'vitest';
import { fitting, overLine } from '../src/ui/charts/overLine';

const size = { width: 100, height: 90 };
const line = [
  { x: 4, y: 100 },
  { x: 100, y: 100 },
  { x: 160, y: 40 },
  { x: 290, y: 60 },
];

describe('the bubble with the sets', () => {
  it('in the middle over the point, 13 px over the highest place of the line under it', () => {
    expect(overLine(line[2]!, line, size, 320)).toEqual({ x: 110, y: 40 - 13 - 90 });
    // Over a low point the line next to it is higher
    expect(overLine(line[1]!, line, size, 320).y).toBeLessThan(100 - 13 - 90);
  });

  it('stays in the card at both edges', () => {
    expect(overLine(line[0]!, line, size, 320).x).toBe(-8);
    expect(overLine({ x: 315, y: 60 }, line, size, 320).x).toBe(228);
  });

  it('is never on the line, also between its points, for any point and height', () => {
    for (const p of line)
      for (const height of [50, 150, 250]) {
        const at = overLine(p, line, { width: 100, height }, 320);
        for (let x = at.x; x <= at.x + 100; x++) {
          const i = line.findIndex((b) => b.x >= x);
          if (i < 1) continue;
          const [a, b] = [line[i - 1]!, line[i]!];
          expect(a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x)).toBeGreaterThan(at.y + height);
        }
      }
  });
});

it('a bubble wider than the card gets smaller, just enough to fit', () => {
  expect(fitting(200, 300)).toBe(1);
  expect(fitting(0, 300)).toBe(1); // not measured yet
  const width = 400 * fitting(400, 300);
  const { x } = overLine({ x: 290, y: 100 }, [{ x: 290, y: 100 }], { width, height: 50 }, 300);
  expect([x, x + width]).toEqual([-8, 308]);
});
