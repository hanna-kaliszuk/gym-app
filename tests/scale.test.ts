import { describe, expect, it } from 'vitest';
import { roomyTicks } from '../src/ui/charts/scale';

describe('ticks of the small chart', () => {
  it.each([
    [50, 57.5, [45, 50, 55, 60]],
    [42.5, 57.5, [40, 50, 60]],
    [35, 57.5, [30, 40, 50, 60]],
    [52.5, 57.5, [50, 55, 60]],
    [40, 47.5, [35, 40, 45, 50]],
    [50, 50, [45, 50, 55]],
    [0, 5, [0, 2.5, 5, 7.5]],
  ])('from %d to %d kg', (min, max, ticks) => {
    expect(roomyTicks(min, max, false)).toEqual(ticks);
  });

  it('repetitions and seconds: whole numbers only', () => {
    expect(roomyTicks(8, 9, true)).toEqual([7, 8, 9, 10]);
    expect(roomyTicks(8, 12, true)).toEqual([5, 10, 15]);
    expect(roomyTicks(0, 0, true)).toEqual([0, 1]);
  });

  it('without the room, only around the values', () => {
    expect(roomyTicks(40, 50, false, true)).toEqual([40, 45, 50]);
    expect(roomyTicks(8, 12, true, true)).toEqual([8, 10, 12]);
    expect(roomyTicks(40, 40, false, true).length).toBeGreaterThan(2);
  });

  it('always at most four, and the values always fit', () => {
    for (let min = 0; min < 300; min += 7.25)
      for (let more = 0; more < 400; more += 11.75) {
        const ticks = roomyTicks(min, min + more, false);
        expect(ticks.length).toBeLessThanOrEqual(4);
        expect(ticks.length).toBeGreaterThan(1);
        expect(ticks[0]).toBeLessThanOrEqual(min);
        expect(ticks.at(-1)).toBeGreaterThanOrEqual(min + more);
      }
  });
});
