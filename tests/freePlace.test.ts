import { describe, expect, it } from 'vitest';
import { freePlace, SMALL_BUBBLE } from '../src/ui/charts/freePlace';
import type { Spot } from '../src/ui/charts/goalScale';

describe('the bubble of a low chart', () => {
  it('stays inside and never on the line, whatever its shape', () => {
    const box = { width: 350, height: 126, right: 300, bottom: 96 };
    const shapes: ((n: number) => number)[] = [(n) => 12 + 5 * n, (n) => 90 - 4.6 * n, () => 54, (n) => (n % 2 ? 40 : 56), () => 12, () => 96];
    for (const shape of shapes) {
      const line: Spot[] = Array.from({ length: 17 }, (_, n) => ({ x: 12 + 17.5 * n, y: shape(n) }));
      for (const p of line) {
        const b = freePlace(p, line, box);
        expect(b.x >= 0 && b.x + SMALL_BUBBLE.width <= box.width && b.y >= 0 && b.y + SMALL_BUBBLE.height <= box.height).toBe(true);
        for (const q of line) expect(q.x > b.x && q.x < b.x + SMALL_BUBBLE.width && q.y > b.y && q.y < b.y + SMALL_BUBBLE.height).toBe(false);
      }
    }
  });
});
