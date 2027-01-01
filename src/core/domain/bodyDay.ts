import type { Measurement, Metric } from '../db/types';
import type { BodyMonths, DayValue } from './bodyGoal';
import { monthsBefore } from './dates';
import { metricSeries } from './progress';

/* What was measured on one day, and how each measurement got there. */

export interface MeasuredValue {
  metric: Metric;
  value: number;
  /** The chart, oldest first; the last point is this day. The change counts from the first one. */
  points: DayValue[];
  /** Null for the very first value of this measurement. */
  change: number | null;
}

export interface MeasuredDay {
  date: string;
  /** In the order of the measurements; empty when nothing was measured. */
  values: MeasuredValue[];
  /** Not measured on a day with other values. */
  missing: Metric[];
  /** The day from which all the changes count; 'different' when they do not start together, null without any. */
  since: string | 'different' | null;
}

/** Days with at least one value, oldest first. */
export const measuredDays = (measurements: Measurement[]): string[] => [...new Set(measurements.map((m) => m.date))].sort();

/**
 * The period ends on `date`, so an earlier day looks as it did then. It begins on the start date of
 * the goal, or `months` earlier; with nothing else in it, at the last value from before it.
 */
export function measuredDay(date: string, metrics: Metric[], measurements: Measurement[], { startDate, months }: { startDate: string | null; months: BodyMonths }): MeasuredDay {
  const from = startDate !== null && startDate <= date ? startDate : monthsBefore(date, months);
  const values: MeasuredValue[] = [];
  const missing: Metric[] = [];
  for (const metric of metrics) {
    const until = metricSeries(metric.id, measurements).filter((m) => m.date <= date);
    const latest = until.at(-1);
    if (latest?.date !== date) {
      missing.push(metric);
      continue;
    }
    const inPeriod = until.filter((m) => m.date >= from);
    const points = (inPeriod.length > 1 ? inPeriod : until.slice(-2)).map((m) => ({ date: m.date, value: m.value }));
    values.push({ metric, value: latest.value, points, change: points.length > 1 ? Math.round((latest.value - points[0]!.value) * 100) / 100 : null });
  }
  const starts = [...new Set(values.filter((v) => v.change !== null).map((v) => v.points[0]!.date))];
  return { date, values, missing: values.length > 0 ? missing : [], since: starts.length > 1 ? 'different' : (starts[0] ?? null) };
}

/** The last of the days (oldest first) before `date`. */
export const dayBefore = (days: string[], date: string): string | undefined => days.filter((d) => d < date).at(-1);

/** The day to go to from one without measurements: the last before it, or the first after it. */
export const nearestDay = (days: string[], date: string): string | undefined => dayBefore(days, date) ?? days.find((d) => d > date);

/** The measurement with its chart open until another one is chosen. */
const FIRST_OPEN = 'waist';

/**
 * Whose chart is open; `chosen`: null = none, undefined = nothing chosen yet. One not measured on
 * this day gives way to the first that was, so that there is a chart.
 */
export function openMetric({ values }: Pick<MeasuredDay, 'values'>, chosen: string | null | undefined): string | null {
  if (chosen === null) return null;
  const wanted = chosen ?? FIRST_OPEN;
  return (values.find((v) => v.metric.id === wanted) ?? values[0])?.metric.id ?? null;
}

/** The last value of each measurement from before `date`, by its id. */
export function valuesBefore(date: string, metrics: Metric[], measurements: Measurement[]): Record<string, number> {
  const found = metrics.map((m) => [m.id, metricSeries(m.id, measurements).filter((x) => x.date < date).at(-1)?.value] as const);
  return Object.fromEntries(found.filter((e): e is [string, number] => e[1] !== undefined));
}
