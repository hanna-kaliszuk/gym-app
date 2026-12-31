import { describe, expect, it } from 'vitest';
import { BUBBLE, bubblePlace, clearOf, goalTicks, timeMarks, touch, type Box, type Spot } from '../src/ui/charts/goalScale';

const names = (from: Date, to: Date, width: number) => timeMarks(from, to, width).map((m) => m.text);

describe('the chart of the goal', () => {
  it('round values, without the target', () => {
    expect(goalTicks(60, 85, 85, 220)).toEqual([60, 70, 80]);
    expect(goalTicks(58, 65, 58, 188)).toEqual([60, 62, 64]);
    expect(goalTicks(62, 62.4, 62, 200)).toEqual([62.1, 62.2, 62.3, 62.4]);
  });

  it('names of months, the year where it changes, days for a short time', () => {
    expect(names(new Date(2026, 6, 6, 12), new Date(2027, 6, 5, 12), 274)).toEqual(['lip', 'paź', 'sty 2027', 'kwi', 'lip']);
    expect(names(new Date(2026, 8, 29, 12), new Date(2026, 11, 29, 12), 183)[0]).toBe('paź');
    expect(names(new Date(2026, 11, 20, 12), new Date(2027, 2, 18, 12), 285)).toEqual(['sty', 'lut', 'mar']); // „gru” would touch „sty”
    expect(names(new Date(2027, 1, 18, 12), new Date(2027, 2, 18, 12), 183)).toEqual(['18 lut', '4 mar', '18 mar']);
  });

  it('the bubble is inside the card and never on the line', () => {
    const lines: [Spot[], boolean][] = [
      [[{ x: 16, y: 358 }, { x: 80, y: 310 }, { x: 208, y: 208 }], false],
      [[{ x: 16, y: 134 }, { x: 80, y: 165 }, { x: 133, y: 204 }], true],
    ];
    for (const [line, under] of lines)
      for (const point of line) {
        const b = bubblePlace(point, line, { width: 358, bottom: 358, under });
        expect(b.x).toBeGreaterThanOrEqual(10);
        expect(b.x + BUBBLE.width).toBeLessThanOrEqual(348);
        expect(b.y).toBeGreaterThanOrEqual(10);
        expect(b.y + BUBBLE.height).toBeLessThanOrEqual(358);
        for (let i = 1; i < line.length; i++)
          for (let k = 0; k <= 20; k++) {
            const [a, c] = [line[i - 1]!, line[i]!];
            const [x, y] = [a.x + ((c.x - a.x) * k) / 20, a.y + ((c.y - a.y) * k) / 20];
            expect(x >= b.x && x <= b.x + BUBBLE.width && y >= b.y && y <= b.y + BUBBLE.height).toBe(false);
          }
      }
  });

  it('the bubble leaves the target and its value uncovered when there is another place', () => {
    const line = [{ x: 16, y: 134 }, { x: 117, y: 176 }, { x: 202, y: 214 }, { x: 282, y: 250 }];
    const avoid: Box[] = [{ x: 266, y: 278, width: 48, height: 48 }, { x: 262, y: 327, width: 56, height: 24 }];
    for (const point of line) {
      const b = { ...bubblePlace(point, line, { width: 358, bottom: 358, under: true, avoid }), ...BUBBLE };
      expect(avoid.some((a) => touch(a, b))).toBe(false);
    }
  });

  it('the value of the target goes to a side which the line does not cross', () => {
    const at = (x: number, y: number): Box => ({ x, y, width: 56, height: 24 });
    const [over, under, beside] = [at(262, 120), at(262, 217), at(206, 182)];
    // Ends under the target; goes on past it, straight up
    expect(clearOf([{ x: 16, y: 358 }, { x: 282, y: 240 }], [over, under, beside])).toBe(over);
    expect(clearOf([{ x: 16, y: 358 }, { x: 282, y: 250 }, { x: 290, y: 138 }], [over, under, beside])).toBe(beside);
    expect(clearOf([{ x: 16, y: 130 }, { x: 350, y: 130 }], [over, under])).toBe(under);
    expect(clearOf([], [over, under])).toBe(over);
  });

  it('a line from top to bottom: the bubble goes to the other side of it', () => {
    const line = [{ x: 16, y: 60 }, { x: 60, y: 60 }, { x: 330, y: 70 }];
    expect(bubblePlace(line[1]!, line, { width: 358, bottom: 358, under: false }).y).toBeGreaterThan(60);
  });
});
