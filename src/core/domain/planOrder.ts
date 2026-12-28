import type { Plan, Weekday } from '../db/types';
import type { PlanTime } from './planTime';
import { plansByDay } from './queue';

/** Orders of the list of all plans: by days, by time, by name; each both ways. */
export const PLAN_ORDERS = ['days', 'days-desc', 'time', 'time-desc', 'name', 'name-desc'] as const;
export type PlanOrder = (typeof PLAN_ORDERS)[number];

type Row = { plan: Pick<Plan, 'id' | 'name' | 'weekdays' | 'createdAt'>; time: PlanTime };

const byName = (a: Row, b: Row) => a.plan.name.localeCompare(b.plan.name, 'pl', { numeric: true });

/**
 * By days: from Monday by the first day of a plan, from Sunday by its last one. What an order says
 * nothing about is always last, by name: a plan without a day, or one never done (no real time yet).
 */
export function sortPlans<R extends Row>(rows: R[], order: PlanOrder): R[] {
  if (order === 'name') return [...rows].sort(byName);
  if (order === 'name-desc') return [...rows].sort((a, b) => byName(b, a));

  const byTime = order === 'time' || order === 'time-desc';
  const known = (r: R) => (byTime ? r.time.workouts > 0 : r.plan.weekdays.length > 0);
  const rest = rows.filter((r) => !known(r)).sort(byName);
  const sorted = rows.filter(known);
  if (byTime) {
    const way = order === 'time' ? 1 : -1;
    sorted.sort((a, b) => way * (a.time.minutes - b.time.minutes) || byName(a, b));
  } else {
    // Plans that share a day stay in the order of the week above the list.
    const week = plansByDay(sorted.map((r) => r.plan));
    sorted.sort((a, b) => week.indexOf(a.plan) - week.indexOf(b.plan));
    if (order === 'days-desc') sorted.sort((a, b) => Math.max(...b.plan.weekdays) - Math.max(...a.plan.weekdays));
  }
  return [...sorted, ...rest];
}

/** The orders of „Archiwum”: also what was done, or archived, most recently first. */
export const ARCHIVE_ORDERS = [...PLAN_ORDERS, 'done', 'archived'] as const;
export type ArchiveOrder = (typeof ARCHIVE_ORDERS)[number];

/** A plan, an exercise or an activity, with what it can be sorted by. */
export interface Archived<T> {
  thing: T;
  /** How long it takes; null = not known, or it has no time. */
  minutes: number | null;
  /** When it was last done; null = never. */
  lastAt: number | null;
}
type Thing = { id: string; name: string; weekdays?: Weekday[]; archivedAt?: number };

/** As sortPlans: what an order says nothing about is always last, by name. */
export function sortArchived<T extends Thing, R extends Archived<T>>(rows: (R & Archived<T>)[], order: ArchiveOrder): R[] {
  const wrapped = rows.map((row) => ({
    row,
    plan: { id: row.thing.id, name: row.thing.name, weekdays: row.thing.weekdays ?? [], createdAt: 0 },
    time: { minutes: row.minutes ?? 0, workouts: row.minutes === null ? 0 : 1 },
  }));
  if (order !== 'done' && order !== 'archived') return sortPlans(wrapped, order).map((w) => w.row);
  const at = (r: R) => (order === 'done' ? r.lastAt : r.thing.archivedAt) ?? -Infinity;
  return sortPlans(wrapped, 'name')
    .map((w) => w.row)
    .sort((a, b) => (at(a) === at(b) ? 0 : at(b) - at(a)));
}
