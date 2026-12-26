import type { Exercise, Measurement, Photo, PhotoPose, Session, SetLog } from '../db/types';
import { dateKey } from './dates';
import { bestSet, recordSetIds } from './records';

// --- Exercise history ---------------------------------------------------------------------

export interface HistoryEntry {
  sessionId: string;
  date: number;
  planName: string;
  sets: SetLog[];
}

/** Sets of one exercise grouped by workout, newest first (only finished workouts). */
export function exerciseHistory(exerciseId: string, sets: SetLog[], sessions: Session[]): HistoryEntry[] {
  const done = new Map(sessions.filter((s) => s.status === 'done').map((s) => [s.id, s]));
  const groups = new Map<string, SetLog[]>();
  for (const s of sets) {
    if (s.exerciseId !== exerciseId || !done.has(s.sessionId)) continue;
    const list = groups.get(s.sessionId) ?? [];
    list.push(s);
    groups.set(s.sessionId, list);
  }
  return [...groups.entries()]
    .map(([sessionId, list]) => ({
      sessionId,
      date: done.get(sessionId)!.startedAt,
      planName: done.get(sessionId)!.planName,
      sets: list.sort((a, b) => a.idx - b.idx),
    }))
    .sort((a, b) => b.date - a.date);
}

export interface RecordEvent {
  exercise: Exercise;
  set: SetLog;
  /** Best result of the earlier workouts; null if there were none (the first one, beaten in itself). */
  previous: SetLog | null;
}

/**
 * Records set at or after `since` (ms), newest first, across all exercises. Only finished
 * workouts count, and the first set of an exercise is a baseline, not a record.
 */
export function recentRecords(
  exercises: Exercise[],
  sets: SetLog[],
  sessions: Session[],
  since: number,
): RecordEvent[] {
  const done = new Set(sessions.filter((s) => s.status === 'done').map((s) => s.id));
  const byExercise = new Map<string, SetLog[]>();
  for (const s of sets) {
    if (!done.has(s.sessionId)) continue;
    const list = byExercise.get(s.exerciseId) ?? [];
    list.push(s);
    byExercise.set(s.exerciseId, list);
  }
  const out: RecordEvent[] = [];
  for (const ex of exercises) {
    const list = byExercise.get(ex.id);
    if (!list) continue;
    const ids = recordSetIds(ex.type, list);
    for (const s of list) {
      if (!ids.has(s.id) || s.endedAt < since) continue;
      const earlier = list.filter((e) => e.sessionId !== s.sessionId && e.endedAt < s.endedAt);
      out.push({ exercise: ex, set: s, previous: bestSet(ex.type, earlier) });
    }
  }
  return out.sort((a, b) => b.set.endedAt - a.set.endedAt);
}

/** Keeps only the newest record of each exercise (input newest first). */
export function latestPerExercise(records: RecordEvent[]): RecordEvent[] {
  const seen = new Set<string>();
  return records.filter((r) => !seen.has(r.exercise.id) && seen.add(r.exercise.id));
}

export function currentBest(ex: Exercise, sets: SetLog[]): SetLog | null {
  return bestSet(
    ex.type,
    sets.filter((s) => s.exerciseId === ex.id),
  );
}

// --- Body measurements --------------------------------------------------------------------

/** One value per metric per day: a deterministic id makes "add again" an update. */
export function measurementId(metricId: string, date: string): string {
  return `${metricId}|${date}`;
}

export interface MetricSummary {
  latest: Measurement | null;
  /** latest − first, null with fewer than 2 entries. */
  changeSinceFirst: number | null;
  /** latest − previous, null with fewer than 2 entries. */
  changeSincePrevious: number | null;
}

export function metricSeries(metricId: string, all: Measurement[]): Measurement[] {
  return all.filter((m) => m.metricId === metricId).sort((a, b) => a.date.localeCompare(b.date));
}

export function metricSummary(series: Measurement[]): MetricSummary {
  const latest = series[series.length - 1] ?? null;
  const first = series[0];
  const prev = series[series.length - 2];
  const round = (n: number) => Math.round(n * 100) / 100;
  return {
    latest,
    changeSinceFirst: latest && first && series.length > 1 ? round(latest.value - first.value) : null,
    changeSincePrevious: latest && prev ? round(latest.value - prev.value) : null,
  };
}

// --- Photos -------------------------------------------------------------------------------

/** 'YYYY-MM-DD' minus `months`, clamped to the month's last day (31 May − 3 → 28/29 Feb). */
export function monthsBefore(date: string, months: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const target = new Date(y, m - 1 - months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return dateKey(new Date(target.getFullYear(), target.getMonth(), Math.min(d, lastDay)));
}

const dayNumber = (date: string) => {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d) / 86_400_000;
};

type PhotoMeta = Pick<Photo, 'id' | 'date' | 'pose'>;

/** The photo of a pose closest to `date` (ties → the earlier one). */
export function nearestPhoto<P extends PhotoMeta>(photos: P[], pose: PhotoPose, date: string, excludeId?: string): P | null {
  let best: P | null = null;
  let bestDist = Infinity;
  for (const p of photos) {
    if (p.pose !== pose || p.id === excludeId) continue;
    const dist = Math.abs(dayNumber(p.date) - dayNumber(date));
    if (dist < bestDist || (dist === bestDist && best && p.date < best.date)) {
      best = p;
      bestDist = dist;
    }
  }
  return best;
}

/**
 * "Teraz vs 3 miesiące temu" (spec §4): the latest photo of the pose, and the one closest to
 * three months before it. null if there are fewer than two photos of that pose.
 */
export function nowVsThreeMonths<P extends PhotoMeta>(photos: P[], pose: PhotoPose): { before: P; after: P } | null {
  const ofPose = photos.filter((p) => p.pose === pose).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const after = ofPose[ofPose.length - 1];
  if (!after || ofPose.length < 2) return null;
  const before = nearestPhoto(ofPose, pose, monthsBefore(after.date, 3), after.id);
  return before ? { before, after } : null;
}
