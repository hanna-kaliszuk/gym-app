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

export type ChartMetric = 'load' | 'assistance' | 'seconds' | 'reps';
