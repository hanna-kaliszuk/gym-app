import { measurementId } from '../domain/progress';
import { nameKey } from '../import/planMarkdown';
import type { Measurement, Metric, Weekday } from './types';
import { T } from '../texts';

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

/**
 * Version 3: the built-in „Ramię” is „Biceps” now, with all its values, and „Klatka” is deleted
 * with its values. If the user already had an own „Biceps” on the list, the two become one, so
 * that the name is there once; on the same day the value typed for „Biceps” counts.
 */
export function bodyToV3(metrics: Metric[], measurements: Measurement[]): { metrics: Metric[]; measurements: Measurement[] } {
  const own = metrics.find((m) => !m.builtin && !m.archived && m.unit === 'cm' && nameKey(m.name) === 'biceps');
  const values = new Map<string, Measurement>();
  for (const m of measurements) if (m.metricId !== 'chest' && m.metricId !== own?.id) values.set(m.id, m);
  for (const m of measurements)
    if (own && m.metricId === own.id) {
      const id = measurementId('arm', m.date);
      values.set(id, { ...m, id, metricId: 'arm' });
    }
  return {
    metrics: metrics
      .filter((m) => m.id !== 'chest' && m !== own)
      .map((m) => (m.id === 'arm' ? { ...m, name: T.metrics.arm, archived: false } : m)),
    measurements: [...values.values()],
  };
}
