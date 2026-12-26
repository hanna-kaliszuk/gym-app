import type { Weekday } from './types';

/*
 * Changes to stored rows between schema versions. Used in two places: when the app is updated
 * (db.ts) and when a backup made by an older version is read (backup.ts).
 */

/** Version 2: a plan can have several days — `weekday: 3 | null` became `weekdays: [3] | []`. */
export function planToV2(plan: Record<string, unknown>): void {
  const { weekday } = plan;
  delete plan.weekday;
  plan.weekdays = typeof weekday === 'number' ? [weekday as Weekday] : [];
}
