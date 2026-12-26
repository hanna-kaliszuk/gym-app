import { formatNumber, WEEKDAY_NAMES, type Exercise, type Target, type Weekday } from '../core';
import { WEEKDAY_SHORT } from './components';

/** "40 kg × 10", "wsp. 25 kg × 6", "35 s", "5 kg × 40 s", "? kg × 8" (first time). */
export function formatResult(type: Exercise['type'], t: Target): string {
  const value = type === 'time' ? `${t.value} s` : `${t.value}`;
  if (t.load === null) return `? kg × ${value}`;
  if ((type === 'bodyweight' || type === 'time') && t.load === 0) return type === 'time' ? value : `${value} powt.`;
  const prefix = type === 'assisted' ? 'wsp. ' : '';
  return `${prefix}${formatNumber(t.load)} kg × ${value}`;
}

/** A target. On a first time there is no load to show yet: "8 powt. · wybierz ciężar" (`short`: "8 powt."). */
export function formatTarget(type: Exercise['type'], t: Target, short = false): string {
  if (t.load !== null) return formatResult(type, t);
  const value = type === 'time' ? `${t.value} s` : `${t.value} powt.`;
  if (short) return value;
  return `${value} · wybierz ${type === 'assisted' ? 'wspomaganie' : type === 'weight' ? 'ciężar' : 'obciążenie'}`;
}

/** Days of a plan: "czwartek", "Cz, Nd" or "bez dnia". */
export function formatWeekdays(days: Weekday[]): string {
  if (days.length === 0) return 'bez dnia';
  return days.length === 1 ? WEEKDAY_NAMES[days[0]!]! : days.map((d) => WEEKDAY_SHORT[d]).join(', ');
}
