import type { Exercise, Target } from './db/types';
import { formatNumber } from './domain/numbers';

/** "40 kg × 10", "wsp. 25 kg × 6", "35 s", "5 kg × 40 s", "? kg × 8" (first time). */
export function formatResult(type: Exercise['type'], t: Target): string {
  const value = type === 'time' ? `${t.value} s` : `${t.value}`;
  if (t.load === null) return `? kg × ${value}`;
  if ((type === 'bodyweight' || type === 'time') && t.load === 0) return type === 'time' ? value : `${value} powt.`;
  const prefix = type === 'assisted' ? 'wsp. ' : '';
  return `${prefix}${formatNumber(t.load)} kg × ${value}`;
}
