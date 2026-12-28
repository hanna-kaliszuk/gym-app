import type { Activity, Plan } from '../db/types';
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

/** The same for activities; one without a duration has no time. */
export function sortActivities(activities: Activity[], order: PlanOrder): Activity[] {
  const rows = activities.map((activity) => ({
    activity,
    plan: { ...activity, createdAt: 0 },
    time: { minutes: activity.durationMin ?? 0, workouts: activity.durationMin === undefined ? 0 : 1 },
  }));
  return sortPlans(rows, order).map((r) => r.activity);
}
