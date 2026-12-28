import { formatNumber, plural, type Exercise, type Plan, type Target, type Weekday } from '../core';
import { WEEKDAY_SHORT } from './components';

/** "28 grudnia 2026" */
export const LONG_DATE = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });

/** "40 kg × 10", "wsp. 25 kg × 6", "35 s", "5 kg × 40 s", "? kg × 8" (first time). */
export function formatResult(type: Exercise['type'], t: Target): string {
  const value = type === 'time' ? `${t.value} s` : `${t.value}`;
  if (t.load === null) return `? kg × ${value}`;
  if ((type === 'bodyweight' || type === 'time') && t.load === 0) return type === 'time' ? value : `${value} powt.`;
  const prefix = type === 'assisted' ? 'wsp. ' : '';
  return `${prefix}${formatNumber(t.load)} kg × ${value}`;
}

/** A target. On a first time there is no load to show yet: "8 powt. · wybierz ciężar". */
export function formatTarget(type: Exercise['type'], t: Target): string {
  if (t.load !== null) return formatResult(type, t);
  const value = type === 'time' ? `${t.value} s` : `${t.value} powt.`;
  return `${value} · wybierz ${type === 'assisted' ? 'wspomaganie' : type === 'weight' ? 'ciężar' : 'obciążenie'}`;
}

/** Targets of all sets: "40 kg × 11, 10, 9", or as one result when they are the same. */
export function formatSetTargets(type: Exercise['type'], load: number | null, values: number[]): string {
  const [first = 0, ...others] = values;
  if (others.every((v) => v === first)) return formatResult(type, { load, value: first });
  const list = values.join(', ');
  // The unit once, at the end: "35, 30 s", "12, 11 powt."
  return formatResult(type, { load, value: first }).replace(new RegExp(`${first}(?= s$| powt\\.$|$)`), list);
}

/** Days of a plan or activity: "Cz, Nd" or "bez dnia". */
export function formatWeekdays(days: Weekday[]): string {
  return days.length === 0 ? 'bez dnia' : days.map((d) => WEEKDAY_SHORT[d]).join(', ');
}

/** "Plan A" for "A"; a name that already says it stays. */
export const planTitle = (name: string): string => (/^plan\b/i.test(name) ? name : `Plan ${name}`);

/** "5 ćwiczeń", "ok. 60 min"; a line never breaks inside a part. */
export function planFactParts(plan: Plan, minutes: number | undefined): string[] {
  const n = plan.items.length;
  const parts = [`${n} ${plural(n, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')}`, ...(minutes === undefined ? [] : [`ok. ${minutes} min`])];
  return parts.map((part) => part.replaceAll(' ', '\u00a0'));
}

/** "5 ćwiczeń · ok. 60 min" */
export const planFacts = (plan: Plan, minutes: number | undefined): string => planFactParts(plan, minutes).join(' · ');
