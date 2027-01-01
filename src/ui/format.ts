import { formatNumber, plural, WEEKDAY_NAMES, type Exercise, type Plan, type PlanTime, type SetLog, type Target, type Weekday } from '../core';
import { WEEKDAY_SHORT } from './components';

/** "28 grudnia 2026" */
export const LONG_DATE = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });

/** "28 gru 2026" */
export const SHORT_DATE = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short', year: 'numeric' });

/** "28.12.2026" */
export const DOT_DATE = new Intl.DateTimeFormat('pl-PL', { day: '2-digit', month: '2-digit', year: 'numeric' });

/** Repetitions first, then the load: "10 × 40 kg", "6 × wsp. 25 kg", "35 s", "40 s × 5 kg", "8 × ? kg" (first time). */
export const formatResult = (type: Exercise['type'], t: Target): string => withLoad(type, t.load, `${t.value}`);

/** `values` = one value or a list of them; the unit once, at the end: "35, 30 s". */
function withLoad(type: Exercise['type'], load: number | null, values: string): string {
  const value = type === 'time' ? `${values} s` : values;
  if (load === null) return `${value} × ? kg`;
  if ((type === 'bodyweight' || type === 'time') && load === 0) return type === 'time' ? value : `${value} powt.`;
  const prefix = type === 'assisted' ? 'wsp. ' : '';
  return `${value} × ${prefix}${formatNumber(load)} kg`;
}

/** All sets of one workout: "11, 10 × 40 kg · 8 × 42,5 kg"; of a one-sided exercise "L 11, P 10 × 20 kg". */
export function formatSets(type: Exercise['type'], sets: Pick<SetLog, 'load' | 'value' | 'side'>[]): string {
  const groups: { load: number | null; values: string[] }[] = [];
  for (const { load, value, side } of sets) {
    const text = side ? `${side} ${value}` : `${value}`;
    const last = groups.at(-1);
    if (last && last.load === load) last.values.push(text);
    else groups.push({ load, values: [text] });
  }
  return groups.map((g) => withLoad(type, g.load, g.values.join(', '))).join(' · ');
}

/** A target. On a first time there is no load to show yet: "8 powt. · wybierz ciężar". */
export function formatTarget(type: Exercise['type'], t: Target): string {
  if (t.load !== null) return formatResult(type, t);
  const value = type === 'time' ? `${t.value} s` : `${t.value} powt.`;
  return `${value} · wybierz ${type === 'assisted' ? 'wspomaganie' : type === 'weight' ? 'ciężar' : 'obciążenie'}`;
}

/** Targets of all sets: "11, 10, 9 × 40 kg", or as one result when they are the same. */
export function formatSetTargets(type: Exercise['type'], load: number | null, values: number[]): string {
  const [first = 0, ...others] = values;
  if (others.every((v) => v === first)) return formatResult(type, { load, value: first });
  return withLoad(type, load, values.join(', '));
}

/** Days of a plan or activity: "Cz, Nd" or "bez dnia". */
export function formatWeekdays(days: Weekday[]): string {
  return days.length === 0 ? 'bez dnia' : days.map((d) => WEEKDAY_SHORT[d]).join(', ');
}

export const daysNote = (days: Weekday[]): string => formatWeekdays(days).replace('bez dnia', 'bez\u00a0dnia');

/** Without a finished workout there is no real time, only the default hour. */
export const timeNote = (time: PlanTime): string => (time.minutes !== null ? `ok.\u00a0${time.minutes}\u00a0min` : 'brak\u00a0czasu');

/** Where the time of a plan comes from: "z 5 ostatnich treningów". */
export const timeSource = (workouts: number): string =>
  workouts === 1 ? 'z\u00a0ostatniego treningu' : `z\u00a0${workouts} ostatnich treningów`;

/** "Plan A" for "A"; a name that already says it stays. */
export const planTitle = (name: string): string => (/^plan\b/i.test(name) ? name : `Plan ${name}`);

/** When a training day is: "dziś", "jutro", "czwartek", "za tydzień". */
export const dayFromNow = (daysAway: number, weekday: Weekday): string =>
  daysAway === 0 ? 'dziś' : daysAway === 1 ? 'jutro' : daysAway === 7 ? 'za tydzień' : WEEKDAY_NAMES[weekday]!;

/** "5 ćwiczeń", "ok. 60 min"; a line never breaks inside a part. */
export function planFactParts(plan: Plan, minutes: number | null | undefined): string[] {
  const n = plan.items.length;
  const parts = [`${n} ${plural(n, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')}`, ...(minutes == null ? [] : [`ok. ${minutes} min`])];
  return parts.map((part) => part.replaceAll(' ', '\u00a0'));
}

/** "5 ćwiczeń · ok. 60 min" */
export const planFacts = (plan: Plan, minutes: number | null | undefined): string => planFactParts(plan, minutes).join(' · ');

/** „grudzień 2026” → „Grudzień 2026”, for a title. */
export const capital = (text: string): string => text.replace(/^./, (c) => c.toUpperCase());

const WEEKDAY_DAY_MONTH = new Intl.DateTimeFormat('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' });

/** „piątek, 25 grudnia” → „Piątek, 25 grudnia”, with „25 grudnia” never broken into two lines. */
export const dayInOneLine = (name: string): string => capital(name.replace(/(\d+) /, '$1\u00a0'));

/** 'YYYY-MM-DD' → "Piątek, 25 grudnia"; always without the year. */
export const weekDayName = (key: string): string => dayInOneLine(WEEKDAY_DAY_MONTH.format(dateOf(key)));

/** "28 grudnia" */
export const DAY_MONTH = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long' });

/** "28 gru" */
export const SHORT_DAY = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short' });

/** "28 grudnia"; with the year when it is not the present one: "28 grudnia 2025". */
export const dayOf = (time: number): string =>
  (new Date(time).getFullYear() === new Date().getFullYear() ? DAY_MONTH : LONG_DATE).format(time);

const months = (n: 1 | 3 | 6 | 12): string => (n === 1 ? 'Miesiąc' : n === 12 ? 'Rok' : `${n} mies.`);

/** 'YYYY-MM-DD' at noon: the same day whatever the clocks do. */
export const dateOf = (key: string): Date => new Date(`${key}T12:00`);

/** After „z”: "ostatnich 3 miesięcy" */
export const LAST_MONTHS: Record<1 | 3 | 6 | 12, string> = { 1: 'ostatniego miesiąca', 3: 'ostatnich 3 miesięcy', 6: 'ostatnich 6 miesięcy', 12: 'ostatniego roku' };

/** For Choice: the periods of a chart. */
export const monthOptions = <T extends 1 | 3 | 6 | 12>(list: T[]): { value: T; label: string }[] =>
  list.map((value) => ({ value, label: months(value) }));

/** "dziś", "od 3 dni": how long ago the term of a reminder was. */
export const sinceTerm = (days: number) => (days === 0 ? 'dziś' : `od ${days} ${plural(days, 'dnia', 'dni', 'dni')}`);
