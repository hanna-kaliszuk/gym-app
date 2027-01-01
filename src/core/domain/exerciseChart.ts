import type { Exercise, ExerciseType, Session, SetLog } from '../db/types';
import { dateKey, monthsBefore, startOfDay } from './dates';
import { byName } from './names';
import { roundLoad } from './numbers';
import type { ChartMetric } from './records';

/** The chart of one exercise in Postępy › „Trening”: a point for each workout of the last months. */

export type ChartMonths = 1 | 3 | 6 | 12;

/** Longer than this between two workouts is a break, and the line says so. */
const BREAK_DAYS = 21;

export interface ExerciseChartPoint {
  sessionId: string;
  /** Start of the workout. */
  date: number;
  value: number;
  /** More than three weeks since the point before it. */
  afterBreak: boolean;
  /** Its sets in order, one in each line; the left and the right side of a one-sided exercise together. */
  lines: ChartSet[][];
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

type ChartSet = Pick<SetLog, 'id' | 'sessionId' | 'load' | 'value' | 'endedAt' | 'side'>;

/** The right side right after the left one belongs to it; anything else has a line of its own. */
function linesOf(sets: ChartSet[]): ChartSet[][] {
  const lines: ChartSet[][] = [];
  for (const s of [...sets].sort((a, b) => a.endedAt - b.endedAt)) {
    const last = lines.at(-1);
    if (s.side === 'P' && last?.length === 1 && last[0]!.side === 'L') last.push(s);
    else lines.push([s]);
  }
  return lines;
}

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
  const all = done.map((s) => ({ sessionId: s.id, date: s.startedAt, value: valueOf(metric, bySession.get(s.id)!), lines: linesOf(bySession.get(s.id)!) }));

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

/** The load of most sets of one workout, or the most repetitions or seconds. */
function valueOf(metric: ChartMetric, sets: ChartSet[]): number {
  if (metric === 'load' || metric === 'assistance') return usualLoad(sets);
  return Math.max(...sets.map((s) => s.value));
}

/** The load that occurs most often; the smaller one when two occur equally often. */
function usualLoad(sets: Pick<SetLog, 'load'>[]): number {
  const times = new Map<number, number>();
  for (const s of sets) {
    const load = roundLoad(s.load ?? 0);
    times.set(load, (times.get(load) ?? 0) + 1);
  }
  return [...times].sort(([a, n], [b, m]) => m - n || a - b)[0]![0];
}

export interface SetRanges {
  sets: number;
  /** Repetitions or seconds: the least and the most. */
  values: [number, number];
  /** Null = every set without a load. */
  loads: [number, number] | null;
}

/** One workout in short: how many sets, and between what their results were. */
export function setRanges(sets: Pick<SetLog, 'load' | 'value'>[]): SetRanges {
  const range = (list: number[]): [number, number] => [Math.min(...list), Math.max(...list)];
  const loads = range(sets.map((s) => s.load ?? 0));
  return { sets: sets.length, values: range(sets.map((s) => s.value)), loads: loads[1] > 0 ? loads : null };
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

type Used = Pick<Exercise, 'id' | 'name' | 'archived'>;
type OfSet = Pick<SetLog, 'exerciseId' | 'sessionId'>;
type OfSession = Pick<Session, 'id' | 'status' | 'startedAt'>;

/** Exercises that can be on the chart, with the number of finished workouts: done most often first, then done last, then by name. */
export function chartExercises<E extends Used>(exercises: E[], sets: OfSet[], sessions: OfSession[]): { exercise: E; workouts: number }[] {
  const startOf = new Map(sessions.filter((s) => s.status === 'done').map((s) => [s.id, s.startedAt]));
  const done = new Map<string, Set<string>>();
  for (const s of sets) {
    if (!startOf.has(s.sessionId)) continue;
    done.set(s.exerciseId, (done.get(s.exerciseId) ?? new Set()).add(s.sessionId));
  }
  return exercises
    .filter((e) => !e.archived)
    .map((exercise) => {
      const own = [...(done.get(exercise.id) ?? [])];
      return { exercise, workouts: own.length, lastAt: Math.max(0, ...own.map((id) => startOf.get(id)!)) };
    })
    .sort((a, b) => b.workouts - a.workouts || b.lastAt - a.lastAt || byName(a.exercise, b.exercise))
    .map(({ exercise, workouts }) => ({ exercise, workouts }));
}

/**
 * The exercise on the chart: the chosen one, or the one done in the most workouts (then the one
 * done last). An archived or deleted one is not shown, also when it was chosen.
 */
export function chartExercise<E extends Used>(chosenId: string | null, exercises: E[], sets: OfSet[], sessions: OfSession[]): E | null {
  const chosen = exercises.find((e) => e.id === chosenId && !e.archived);
  if (chosen) return chosen;
  const first = chartExercises(exercises, sets, sessions)[0];
  return first && first.workouts > 0 ? first.exercise : null;
}
