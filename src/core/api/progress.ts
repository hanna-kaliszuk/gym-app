import { useLiveQuery } from 'dexie-react-hooks';
import * as body from '../db/body';
import { db } from '../db/db';
import type { Exercise, Measurement, Metric, Photo, PhotoPose, SetLog } from '../db/types';
import { parseNumber } from '../domain/numbers';
import { exerciseChart, type ChartMonths, type ExerciseChart } from '../domain/exerciseChart';
import { inPeriod, periodOf, type PeriodChoice } from '../domain/periods';
import { exerciseHistory, metricSeries, metricSummary, type MetricSummary } from '../domain/progress';
import { bestSet, chartSeries, recordSetIds, type ChartMetric } from '../domain/records';
import { processPhoto } from '../photos/processImage';

// --- Exercises -----------------------------------------------------------------------------------

/** Exercises with finished sets, most recently done first, with their best result. */
export function useExerciseList(): { exercise: Exercise; best: SetLog; lastAt: number }[] | undefined {
  return useLiveQuery(async () => {
    const [exercises, sets, sessions] = await Promise.all([db.exercises.toArray(), db.sets.toArray(), db.sessions.toArray()]);
    const done = new Set(sessions.filter((s) => s.status === 'done').map((s) => s.id));
    return exercises
      .flatMap((exercise) => {
        const own = sets.filter((s) => s.exerciseId === exercise.id && done.has(s.sessionId));
        return own.length ? [{ exercise, best: bestSet(exercise.type, own)!, lastAt: Math.max(...own.map((s) => s.endedAt)) }] : [];
      })
      .sort((a, b) => b.lastAt - a.lastAt);
  });
}

export interface ExerciseProgressData {
  exercise: Exercise;
  best: SetLog | null;
  /** What the chart shows (weight, assistance, seconds or reps) — one point per workout. */
  metric: ChartMetric;
  points: { sessionId: string; date: number; value: number; record: boolean }[];
  /** Finished workouts with this exercise, newest first. */
  history: { sessionId: string; date: number; planName: string; sets: { set: SetLog; isRecord: boolean }[] }[];
}

/** `undefined` while loading, `null` if the exercise does not exist. */
export function useExerciseProgress(exerciseId: string): ExerciseProgressData | null | undefined {
  return useLiveQuery(async () => {
    const exercise = await db.exercises.get(exerciseId);
    if (!exercise) return null;
    const sets = await db.sets.where('[exerciseId+endedAt]').between([exercise.id, -Infinity], [exercise.id, Infinity]).toArray();
    const sessions = await db.sessions.where('id').anyOf([...new Set(sets.map((s) => s.sessionId))]).toArray();
    const history = exerciseHistory(exercise.id, sets, sessions);
    const finished = history.flatMap((h) => h.sets);
    const records = recordSetIds(exercise.type, finished);
    const recordSessions = new Set(finished.filter((s) => records.has(s.id)).map((s) => s.sessionId));
    const { metric, points } = chartSeries(exercise.type, finished);
    return {
      exercise,
      best: bestSet(exercise.type, finished),
      metric,
      points: points.map((pt) => ({ ...pt, record: recordSessions.has(pt.sessionId) })),
      history: history.map((h) => ({ ...h, sets: h.sets.map((set) => ({ set, isRecord: records.has(set.id) })) })),
    };
  }, [exerciseId]);
}

/** The part of an exercise's chart and history that falls in one period. */
export function exerciseInPeriod(
  { points, history }: Pick<ExerciseProgressData, 'points' | 'history'>,
  choice: PeriodChoice,
  now: Date,
): Pick<ExerciseProgressData, 'points' | 'history'> {
  const period = periodOf(choice, now);
  return {
    points: points.filter((p) => inPeriod(period, p.date)),
    history: history.filter((h) => inPeriod(period, h.date)),
  };
}

export interface ExercisePeriodData extends ExerciseProgressData {
  /** Points and history of the chosen period only; the record and `history` are of all time. */
  shown: Pick<ExerciseProgressData, 'points' | 'history'>;
}

/** Like useExerciseProgress, with the part for the chosen period. */
export function useExercisePeriod(exerciseId: string, choice: PeriodChoice): ExercisePeriodData | null | undefined {
  const data = useExerciseProgress(exerciseId);
  return data && { ...data, shown: exerciseInPeriod(data, choice, new Date()) };
}

/** Everything about one exercise, with its chart for the last `months`. `undefined` while loading, `null` without the exercise. */
export function useExerciseHistory(exerciseId: string, months: ChartMonths): ExerciseHistoryData | null | undefined {
  // The period is not part of the query, so another one shows at once, without an empty moment.
  const progress = useExerciseProgress(exerciseId);
  if (!progress) return progress;
  const { exercise, best, history } = progress;
  const sets = history.flatMap((h) => h.sets.map((s) => s.set));
  const sessions = history.map((h) => ({ id: h.sessionId, status: 'done' as const, startedAt: h.date }));
  return { exercise, best, history, chart: exerciseChart(exercise.type, sets, sessions, months, new Date()) };
}

export interface ExerciseHistoryData extends Pick<ExerciseProgressData, 'exercise' | 'best' | 'history'> {
  chart: ExerciseChart;
}

// --- Body measurements ---------------------------------------------------------------------------

export interface BodyData {
  /** Measurements in use (not removed), in their order. */
  metrics: Metric[];
  /** Those with values: all entries (oldest first) and the latest value with changes. */
  withValues: { metric: Metric; series: Measurement[]; summary: MetricSummary }[];
  /** Those without any value yet. */
  empty: Metric[];
}

export function useBody(): BodyData | undefined {
  const data = useLiveQuery(async () => ({
    metrics: (await db.metrics.toArray()).filter((m) => !m.archived).sort((a, b) => a.order - b.order),
    measurements: await db.measurements.toArray(),
  }));
  if (!data) return undefined;
  const withValues = data.metrics
    .map((metric) => ({ metric, series: metricSeries(metric.id, data.measurements) }))
    .filter((x) => x.series.length > 0)
    .map((x) => ({ ...x, summary: metricSummary(x.series) }));
  const has = new Set(withValues.map((x) => x.metric.id));
  return { metrics: data.metrics, withValues, empty: data.metrics.filter((m) => !has.has(m.id)) };
}

/**
 * Saves the typed values (empty ones are skipped) for `date` ('YYYY-MM-DD'); the same date
 * replaces the earlier entry. Returns how many were saved; throws with a Polish message.
 */
export async function saveMeasurements(date: string, typed: Record<string, string>, metrics: Metric[]): Promise<number> {
  const entries = Object.entries(typed).filter(([, v]) => v.trim() !== '');
  if (!entries.length) throw new Error('Wpisz co najmniej jedną wartość');
  const parsed = entries.map(([id, v]) => [id, parseNumber(v)] as const);
  const bad = parsed.find(([, v]) => v === null || v <= 0);
  if (bad) throw new Error(`Zła wartość: ${metrics.find((m) => m.id === bad[0])?.name}`);
  for (const [id, v] of parsed) await body.saveMeasurement(db, id, date, v!);
  return parsed.length;
}

export const deleteMeasurement = (id: string) => body.deleteMeasurement(db, id);
/** Own measurement (e.g. "Udo"). Throws with a Polish message. */
export const createMetric = (name: string, unit: Metric['unit']) => body.createMetric(db, name, unit);
/** Hidden from the list; saved values stay. */
export const archiveMetric = (id: string) => body.archiveMetric(db, id);

// --- Photos ----------------------------------------------------------------------------------------

/** All progress photos (unsorted), with their image data. */
export function usePhotos(): Photo[] | undefined {
  return useLiveQuery(() => db.photos.toArray());
}

/** Scales the picture down (≤ 2000 px), removes location/camera data, saves it. */
export async function addPhoto(file: Blob, date: string, pose: PhotoPose): Promise<void> {
  await body.addPhoto(db, { date, pose, ...(await processPhoto(file)) });
}
export const updatePhoto = (id: string, changes: { date?: string; pose?: PhotoPose }) => body.updatePhoto(db, id, changes);
/** Swaps the picture itself; date and pose stay. Processed like a new photo. */
export async function replacePhoto(id: string, file: Blob): Promise<void> {
  await body.replacePhotoImage(db, id, await processPhoto(file));
}
export const deletePhoto = (id: string) => body.deletePhoto(db, id);
export { nearestPhoto, nowVsThreeMonths } from '../domain/progress';
