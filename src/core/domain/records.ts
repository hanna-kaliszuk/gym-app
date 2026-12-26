import type { ExerciseType, SetLog } from '../db/types';
import { sameLoad } from './numbers';

type RecordSet = Pick<SetLog, 'id' | 'load' | 'value' | 'endedAt' | 'sessionId'>;

/**
 * Positive if `a` is a better result than `b` (spec decision 8):
 * higher load wins (lower for assisted); at equal load, more reps/seconds wins.
 */
export function compareResults(type: ExerciseType, a: RecordSet, b: RecordSet): number {
  const la = a.load ?? 0;
  const lb = b.load ?? 0;
  if (!sameLoad(la, lb)) return type === 'assisted' ? lb - la : la - lb;
  return a.value - b.value;
}

/**
 * Ids of sets that set a new record at the time they were done. The very first set of an
 * exercise is the baseline, not a record.
 */
export function recordSetIds(type: ExerciseType, sets: RecordSet[]): Set<string> {
  const sorted = [...sets].sort((a, b) => a.endedAt - b.endedAt);
  const ids = new Set<string>();
  let best: RecordSet | null = null;
  for (const s of sorted) {
    if (!best) best = s;
    else if (compareResults(type, s, best) > 0) {
      ids.add(s.id);
      best = s;
    }
  }
  return ids;
}

export function bestSet<T extends RecordSet>(type: ExerciseType, sets: T[]): T | null {
  let best: T | null = null;
  for (const s of sets) if (!best || compareResults(type, s, best) > 0) best = s;
  return best;
}

export interface ChartPoint {
  sessionId: string;
  date: number;
  value: number;
}

export type ChartMetric = 'load' | 'assistance' | 'seconds' | 'reps';

/**
 * One point per workout (spec decision 9): working load for weight; assistance for assisted;
 * seconds for time; for bodyweight, load if any load was added, otherwise reps.
 * Working load = load of the session's last set.
 */
export function chartSeries(
  type: ExerciseType,
  sets: RecordSet[],
): { metric: ChartMetric; points: ChartPoint[] } {
  const bySession = new Map<string, RecordSet[]>();
  for (const s of [...sets].sort((a, b) => a.endedAt - b.endedAt)) {
    const list = bySession.get(s.sessionId) ?? [];
    list.push(s);
    bySession.set(s.sessionId, list);
  }
  const groups = [...bySession.entries()];
  const usesLoad = type === 'bodyweight' && sets.some((s) => (s.load ?? 0) > 0);
  const metric: ChartMetric =
    type === 'weight' || usesLoad ? 'load' : type === 'assisted' ? 'assistance' : type === 'time' ? 'seconds' : 'reps';

  const points = groups.map(([sessionId, list]) => {
    const lastSet = list[list.length - 1]!;
    const value =
      metric === 'load' || metric === 'assistance'
        ? lastSet.load ?? 0
        : Math.max(...list.map((s) => s.value));
    return { sessionId, date: list[0]!.endedAt, value };
  });
  return { metric, points };
}
