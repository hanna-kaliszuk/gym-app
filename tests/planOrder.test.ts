import { expect, it } from 'vitest';
import type { Weekday } from '../src/core/db/types';
import { sortArchived, sortPlans, type ArchiveOrder, type PlanOrder } from '../src/core/domain/planOrder';

let created = 0;
/** minutes: null = no finished workout yet, so the time is only the default hour. */
const row = (name: string, weekdays: Weekday[], minutes: number | null) => ({
  plan: { id: name, name, weekdays, createdAt: created++ },
  time: { minutes: minutes ?? 60, workouts: minutes === null ? 0 : 3 },
});
const rows = [
  row('Rozciąganie', [], 20),
  row('Dół', [3], 70),
  row('Góra', [0, 4], 60),
  row('Extra', [], null),
  row('Brzuch', [0], 25),
];
const order = (o: PlanOrder) => sortPlans(rows, o).map((r) => r.plan.name);

it('by days: from the first day or from the last one; without a day always last', () => {
  expect(order('days')).toEqual(['Góra', 'Brzuch', 'Dół', 'Extra', 'Rozciąganie']);
  expect(order('days-desc')).toEqual(['Góra', 'Dół', 'Brzuch', 'Extra', 'Rozciąganie']);
});

it('by time: a plan never done has no time and is always last', () => {
  expect(order('time')).toEqual(['Rozciąganie', 'Brzuch', 'Góra', 'Dół', 'Extra']);
  expect(order('time-desc')).toEqual(['Dół', 'Góra', 'Brzuch', 'Rozciąganie', 'Extra']);
});

it('by name in Polish, with numbers as numbers', () => {
  expect(order('name')).toEqual(['Brzuch', 'Dół', 'Extra', 'Góra', 'Rozciąganie']);
  expect(order('name-desc')).toEqual(['Rozciąganie', 'Góra', 'Extra', 'Dół', 'Brzuch']);
  const more = ['Plan 10', 'Łydki', 'Plan 2', 'Lekki', 'Mocny'].map((n) => row(n, [], null));
  expect(sortPlans(more, 'name').map((r) => r.plan.name)).toEqual(['Lekki', 'Łydki', 'Mocny', 'Plan 2', 'Plan 10']);
});

it('does not change the list it gets', () => {
  const before = [...rows];
  order('time');
  expect(rows).toEqual(before);
});

it('the archive: also what was done or archived most recently; never, or not known, is last', () => {
  const item = (name: string, weekdays: Weekday[], minutes: number | null, lastAt: number | null, archivedAt?: number) => ({
    thing: { id: name, name, weekdays, ...(archivedAt === undefined ? {} : { archivedAt }) },
    minutes,
    lastAt,
  });
  const all = [item('Yoga', [1], 30, 5, 100), item('Bieganie', [0, 6], null, null), item('Basen', [2], 60, 9), item('Tenis', [3], 90, null, 200)];
  const names = (o: ArchiveOrder) => sortArchived(all, o).map((a) => a.thing.name);
  expect(names('days')).toEqual(['Bieganie', 'Yoga', 'Basen', 'Tenis']);
  expect(names('time')).toEqual(['Yoga', 'Basen', 'Tenis', 'Bieganie']);
  expect(names('time-desc')).toEqual(['Tenis', 'Basen', 'Yoga', 'Bieganie']);
  expect(names('name-desc')).toEqual(['Yoga', 'Tenis', 'Bieganie', 'Basen']);
  expect(names('done')).toEqual(['Basen', 'Yoga', 'Bieganie', 'Tenis']);
  expect(names('archived')).toEqual(['Tenis', 'Yoga', 'Basen', 'Bieganie']);
});
