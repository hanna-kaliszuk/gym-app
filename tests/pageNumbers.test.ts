import { expect, it } from 'vitest';
import { pageNumbers } from '../src/ui/pageNumbers';

const shown = (page: number, count: number) => pageNumbers(page, count).map((n) => n ?? '…').join(' ');

it('the first, the last and the ones next to the open page; a gap of one is just that page', () => {
  expect(shown(1, 9)).toBe('1 2 … 9');
  expect(shown(2, 9)).toBe('1 2 3 … 9');
  expect(shown(4, 9)).toBe('1 2 3 4 5 … 9');
  expect(shown(5, 9)).toBe('1 … 4 5 6 … 9');
  expect(shown(9, 9)).toBe('1 … 8 9');
  expect(shown(1, 3)).toBe('1 2 3');
  expect(shown(1, 1)).toBe('1');
});

it('never more than seven things in the line', () => {
  for (let count = 1; count < 60; count++)
    for (let page = 1; page <= count; page++) {
      const list = pageNumbers(page, count);
      expect(list.length).toBeLessThanOrEqual(7);
      expect(list).toContain(page);
    }
});
