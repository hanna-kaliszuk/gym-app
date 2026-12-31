import { useLiveQuery } from 'dexie-react-hooks';
import * as body from '../db/body';
import { bodyGoal, bodyMonths } from '../db/bodyGoal';
import { BUILTIN_METRICS, db } from '../db/db';
import type { Exercise, Measurement, Metric, Photo, PhotoPose, SetLog } from '../db/types';
import { measuredDays } from '../domain/bodyDay';
import type { BodyMonths } from '../domain/bodyGoal';
import { dateKey } from '../domain/dates';
import { parseNumber } from '../domain/numbers';
import { exerciseChart, type ChartMonths, type ExerciseChart } from '../domain/exerciseChart';
import type { PhotoCrop } from '../domain/photoCrop';
import { exerciseHistory, metricSeries } from '../domain/progress';
import { bestSet, chartSeries, recordSetIds, type ChartMetric } from '../domain/records';
import { processPhoto } from '../photos/processImage';

// --- Exercises -----------------------------------------------------------------------------------

export interface ExerciseProgressData {
  exercise: Exercise;
  /** The record; when it was repeated, the first time. */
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
    const finished = history.flatMap((h) => h.sets).sort((a, b) => a.endedAt - b.endedAt);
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

/** The built-in ones, in their order. Own ones could be added once; an old backup may still have them. */
const BUILTIN = new Set(BUILTIN_METRICS.map((m) => m.id));
const metricsInUse = async (): Promise<Metric[]> => (await db.metrics.toArray()).filter((m) => BUILTIN.has(m.id)).sort((a, b) => a.order - b.order);

export interface BodyData {
  metrics: Metric[];
  /** Those with values: all entries (oldest first) and the latest one. */
  withValues: {
    metric: Metric;
    series: Measurement[];
    latest: Measurement;
  }[];
}

export function useBody(): BodyData | undefined {
  const data = useLiveQuery(async () => ({
    metrics: await metricsInUse(),
    measurements: await db.measurements.toArray(),
  }));
  if (!data) return undefined;
  const withValues = data.metrics
    .map((metric) => ({ metric, series: metricSeries(metric.id, data.measurements) }))
    .flatMap((x) => {
      const latest = x.series.at(-1);
      return latest ? [{ ...x, latest }] : [];
    });
  return { metrics: data.metrics, withValues };
}

export interface MeasurementsData {
  metrics: Metric[];
  measurements: Measurement[];
  /** Days with values, oldest first. */
  days: string[];
  period: { startDate: string | null; months: BodyMonths };
}

/** For "Postępy" › "Pomiary"; `measuredDay` gives one day of it. `undefined` while loading. */
export function useMeasurements(): MeasurementsData | undefined {
  return useLiveQuery(async () => {
    const [metrics, all, goal, months] = await Promise.all([metricsInUse(), db.measurements.toArray(), bodyGoal(db), bodyMonths(db)]);
    const used = new Set(metrics.map((m) => m.id));
    const measurements = all.filter((m) => used.has(m.metricId));
    // A goal still being set does not count yet.
    return { metrics, measurements, days: measuredDays(measurements), period: { startDate: goal?.target == null ? null : goal.startDate, months } };
  });
}

/** Something typed that is not a number above 0; `metricIds` says where. */
export class WrongValues extends Error {
  constructor(readonly metricIds: string[]) {
    super('Wpisz liczbę większą od 0');
  }
}

/**
 * Saves what was changed on a day, as typed, by metric id: '' takes the value of that day away. Nothing is
 * saved when anything is wrong; then it throws with a Polish message.
 */
export async function saveMeasurements(date: string, typed: Record<string, string>): Promise<void> {
  if (!date) throw new Error('Wybierz datę');
  if (date > dateKey(new Date())) throw new Error('Ten dzień jeszcze nie nadszedł');
  const values = Object.entries(typed).map(([id, v]) => [id, v.trim() === '' ? null : (parseNumber(v) ?? NaN)] as const);
  const wrong = values.filter(([, v]) => v !== null && !(v > 0)).map(([id]) => id);
  if (wrong.length > 0) throw new WrongValues(wrong);
  await body.saveDay(db, date, Object.fromEntries(values));
}

/** "Usuń pomiary z tego dnia". */
export async function deleteMeasuredDay(date: string): Promise<void> {
  await body.saveDay(db, date, Object.fromEntries((await metricsInUse()).map((m) => [m.id, null])));
}

// --- Photos ----------------------------------------------------------------------------------------

/** All progress photos (unsorted), with their image data. */
export function usePhotos(): Photo[] | undefined {
  return useLiveQuery(() => db.photos.toArray());
}

export type { Picture } from '../db/body';

/** Makes a chosen file ready to be shown, cropped and saved: scaled down (≤ 2000 px), without location and camera data. */
export const preparePicture = (file: Blob): Promise<body.Picture> => processPhoto(file);

function checkPhotoDate(date: string): void {
  if (!date) throw new Error('Wybierz datę');
  if (date > dateKey(new Date())) throw new Error('Ten dzień jeszcze nie nadszedł');
}

/** Saves the photos of one day, all of them or none. Throws with a Polish message. */
export async function addPhotos(date: string, photos: { pose: PhotoPose; picture: body.Picture; crop?: PhotoCrop }[]): Promise<void> {
  checkPhotoDate(date);
  if (photos.length === 0) throw new Error('Wybierz zdjęcie');
  await body.addPhotos(
    db,
    photos.map(({ pose, picture, crop }) => ({ date, pose, ...picture, ...(crop && { crop }) })),
  );
}

/** Saves what was changed in a photo, everything together. */
export async function savePhoto(id: string, changes: body.PhotoChanges): Promise<void> {
  if (changes.date !== undefined) checkPhotoDate(changes.date);
  await body.updatePhoto(db, id, changes);
}

/** Scales the picture down (≤ 2000 px), removes location/camera data, saves it. */
export async function addPhoto(file: Blob, date: string, pose: PhotoPose): Promise<void> {
  await body.addPhoto(db, { date, pose, ...(await processPhoto(file)) });
}
export const updatePhoto = (id: string, changes: { date?: string; pose?: PhotoPose }) => body.updatePhoto(db, id, changes);
/** Swaps the picture itself; date and pose stay. Processed like a new photo. */
export async function replacePhoto(id: string, file: Blob): Promise<void> {
  await body.updatePhoto(db, id, { picture: await processPhoto(file) });
}
export const deletePhoto = (id: string) => body.deletePhoto(db, id);
export { nearestPhoto, nowVsThreeMonths } from '../domain/progress';
