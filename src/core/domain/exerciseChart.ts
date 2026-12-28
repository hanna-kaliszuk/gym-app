import type { ExerciseType, Session, SetLog } from '../db/types';
import { dateKey, startOfDay } from './dates';
import { monthsBefore } from './progress';
import { bestSet, type ChartMetric } from './records';

/** The chart of one exercise in Postępy › „Trening”: a point for each workout of the last months. */

export type ChartMonths = 3 | 6 | 12;

/** Longer than this between two workouts is a break, and the line says so. */
const BREAK_DAYS = 21;

export interface ExerciseChartPoint {
  sessionId: string;
  /** Start of the workout. */
  date: number;
  value: number;
  /** More than three weeks since the point before it. */
  afterBreak: boolean;
}

export interface ChartChange {
  /** The number itself went up or down: assistance that fell is −33%. Null = not in percent (from 0). */
  percent: number | null;
  /** For assistance less is better. */
  is: 'better' | 'worse' | 'same';
}

export interface ExerciseChart {
  metric: ChartMetric;
  /** The result of the last workout ever, also one from before the period; null = no workouts. */
  last: number | null;
  /** All finished workouts with the exercise, also from before the period. */
  workouts: number;
  /** From this day until now. */
  start: Date;
  /** Oldest first, only from the period. */
  points: ExerciseChartPoint[];
  /** From the first point to the last one; null with fewer than two. */
  change: ChartChange | null;
}

type ChartSet = Pick<SetLog, 'id' | 'sessionId' | 'load' | 'value' | 'endedAt'>;

export function exerciseChart(
  type: ExerciseType,
  sets: ChartSet[],
  sessions: Pick<Session, 'id' | 'status' | 'startedAt'>[],
  months: ChartMonths,
  now: Date,
): ExerciseChart {
  const bySession = new Map<string, ChartSet[]>();
  for (const s of sets) bySession.set(s.sessionId, [...(bySession.get(s.sessionId) ?? []), s]);
  const done = sessions
    .filter((s) => s.status === 'done' && bySession.has(s.id))
    .sort((a, b) => a.startedAt - b.startedAt);

  const metric = metricOf(type, done.flatMap((s) => bySession.get(s.id)!));
  const all = done.map((s) => ({ sessionId: s.id, date: s.startedAt, value: valueOf(type, metric, bySession.get(s.id)!) }));

  const [y, m, d] = monthsBefore(dateKey(now), months).split('-').map(Number) as [number, number, number];
  const start = new Date(y, m - 1, d);
  const points = all
    .filter((p) => p.date >= start.getTime() && p.date <= now.getTime())
    .map((p, i, list) => ({ ...p, afterBreak: i > 0 && daysBetween(list[i - 1]!.date, p.date) > BREAK_DAYS }));

  return {
    metric,
    last: all.at(-1)?.value ?? null,
    workouts: all.length,
    start,
    points,
    change: points.length > 1 ? changeOf(metric, points[0]!.value, points.at(-1)!.value) : null,
  };
}

/** Exercises without a load are measured with repetitions, until any load is added. */
function metricOf(type: ExerciseType, sets: ChartSet[]): ChartMetric {
  if (type === 'weight') return 'load';
  if (type === 'assisted') return 'assistance';
  if (type === 'time') return 'seconds';
  return sets.some((s) => (s.load ?? 0) > 0) ? 'load' : 'reps';
}

/** The heaviest load (the smallest assistance), or the most repetitions or seconds, of one workout. */
function valueOf(type: ExerciseType, metric: ChartMetric, sets: ChartSet[]): number {
  if (metric === 'load' || metric === 'assistance') return bestSet(type, sets)!.load ?? 0;
  return Math.max(...sets.map((s) => s.value));
}

function changeOf(metric: ChartMetric, first: number, last: number): ChartChange {
  const diff = last - first;
  if (Math.abs(diff) < 1e-6) return { percent: 0, is: 'same' };
  const better = metric === 'assistance' ? diff < 0 : diff > 0;
  // A change too small to round to 1% is still a change.
  const percent = first > 0 ? Math.sign(diff) * Math.max(1, Math.round((Math.abs(diff) / first) * 100)) : null;
  return { percent, is: better ? 'better' : 'worse' };
}

/** Calendar days, so that neither the hour nor the change to summer time matters. */
const daysBetween = (a: number, b: number): number =>
  Math.round((startOfDay(new Date(b)).getTime() - startOfDay(new Date(a)).getTime()) / 86_400_000);
