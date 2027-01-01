import { formatNumber, WEEKDAY_NAMES, type Exercise, type Plan, type PlanTime, type SetLog, type Target, type Weekday } from '../core';
import { WEEKDAY_SHORT } from './components';
import { T } from './texts';

/** "28 grudnia 2026" */
export const LONG_DATE = new Intl.DateTimeFormat(T.locale, { day: 'numeric', month: 'long', year: 'numeric' });

/** "28 gru 2026" */
export const SHORT_DATE = new Intl.DateTimeFormat(T.locale, { day: 'numeric', month: 'short', year: 'numeric' });

/** "28.12.2026" */
export const DOT_DATE = new Intl.DateTimeFormat(T.locale, { day: '2-digit', month: '2-digit', year: 'numeric' });

/** Repetitions first, then the load: "10 × 40 kg", "6 × wsp. 25 kg", "35 s", "40 s × 5 kg", "8 × ? kg" (first time). */
export const formatResult = (type: Exercise['type'], t: Target): string => withLoad(type, t.load, `${t.value}`);

/** `values` = one value or a list of them; the unit once, at the end: "35, 30 s". */
function withLoad(type: Exercise['type'], load: number | null, values: string): string {
  const value = type === 'time' ? T.units.inSeconds(values) : values;
  if (load === null) return T.results.unknownLoad(value);
  if ((type === 'bodyweight' || type === 'time') && load === 0) return type === 'time' ? value : T.results.reps(value);
  return type === 'assisted' ? T.results.withAssistance(value, formatNumber(load)) : T.results.withLoad(value, formatNumber(load));
}

/** All sets of one workout: "11, 10 × 40 kg · 8 × 42,5 kg"; of a one-sided exercise "L 11, P 10 × 20 kg". */
export function formatSets(type: Exercise['type'], sets: Pick<SetLog, 'load' | 'value' | 'side'>[]): string {
  const groups: { load: number | null; values: string[] }[] = [];
  for (const { load, value, side } of sets) {
    const text = side ? `${T.results.sides[side]} ${value}` : `${value}`;
    const last = groups.at(-1);
    if (last && last.load === load) last.values.push(text);
    else groups.push({ load, values: [text] });
  }
  return groups.map((g) => withLoad(type, g.load, g.values.join(', '))).join(' · ');
}

/** A target. On a first time there is no load to show yet: "8 powt. · wybierz ciężar". */
export function formatTarget(type: Exercise['type'], t: Target): string {
  if (t.load !== null) return formatResult(type, t);
  return T.results.choose[type](type === 'time' ? T.units.inSeconds(t.value) : T.results.reps(t.value));
}

/** Targets of all sets: "11, 10, 9 × 40 kg", or as one result when they are the same. */
export function formatSetTargets(type: Exercise['type'], load: number | null, values: number[]): string {
  const [first = 0, ...others] = values;
  if (others.every((v) => v === first)) return formatResult(type, { load, value: first });
  return withLoad(type, load, values.join(', '));
}

/** Days of a plan or activity: "Cz, Nd" or "bez dnia". */
export function formatWeekdays(days: Weekday[]): string {
  return days.length === 0 ? T.dates.noDay : days.map((d) => WEEKDAY_SHORT[d]).join(', ');
}

export const daysNote = (days: Weekday[]): string => formatWeekdays(days).replace(T.dates.noDay, T.dates.noDay.replace(' ', '\u00a0'));

/** Without a finished workout there is no real time, only the default hour. */
export const timeNote = (time: PlanTime): string => (time.minutes !== null ? T.plan.aboutMinutes(time.minutes) : T.plan.noTime);

/** Where the time of a plan comes from: "z 5 ostatnich treningów". */
export const timeSource = T.plan.timeSource;

/** "Plan A" for "A"; a name that already says it stays. */
export const planTitle = T.plan.named;

/** When a training day is: "dziś", "jutro", "czwartek", "za tydzień". */
export const dayFromNow = (daysAway: number, weekday: Weekday): string =>
  daysAway === 0 ? T.dates.todayInside : daysAway === 1 ? T.dates.tomorrowInside : daysAway === 7 ? T.dates.inAWeek : WEEKDAY_NAMES[weekday]!;

/** "5 ćwiczeń", "ok. 60 min"; a line never breaks inside a part. */
export function planFactParts(plan: Plan, minutes: number | null | undefined): string[] {
  const n = plan.items.length;
  const parts = [T.units.exercises(n), ...(minutes == null ? [] : [T.plan.aboutMinutesFact(minutes)])];
  return parts.map((part) => part.replaceAll(' ', '\u00a0'));
}

/** "5 ćwiczeń · ok. 60 min" */
export const planFacts = (plan: Plan, minutes: number | null | undefined): string => planFactParts(plan, minutes).join(' · ');

/** „grudzień 2026” → „Grudzień 2026”, for a title. */
export const capital = (text: string): string => text.replace(/^./, (c) => c.toUpperCase());

const WEEKDAY_DAY_MONTH = new Intl.DateTimeFormat(T.locale, { weekday: 'long', day: 'numeric', month: 'long' });

/** „piątek, 25 grudnia” → „Piątek, 25 grudnia”, with „25 grudnia” never broken into two lines. */
export const dayInOneLine = (name: string): string => capital(name.replace(/(\d+) /, '$1\u00a0'));

/** 'YYYY-MM-DD' → "Piątek, 25 grudnia"; always without the year. */
export const weekDayName = (key: string): string => dayInOneLine(WEEKDAY_DAY_MONTH.format(dateOf(key)));

/** "28 grudnia" */
export const DAY_MONTH = new Intl.DateTimeFormat(T.locale, { day: 'numeric', month: 'long' });

/** "28 gru" */
export const SHORT_DAY = new Intl.DateTimeFormat(T.locale, { day: 'numeric', month: 'short' });

/** "28 grudnia"; with the year when it is not the present one: "28 grudnia 2025". */
export const dayOf = (time: number): string =>
  (new Date(time).getFullYear() === new Date().getFullYear() ? DAY_MONTH : LONG_DATE).format(time);

/** 'YYYY-MM-DD' at noon: the same day whatever the clocks do. */
export const dateOf = (key: string): Date => new Date(`${key}T12:00`);

/** After „z”: "ostatnich 3 miesięcy" */
export const LAST_MONTHS: Record<1 | 3 | 6 | 12, string> = T.dates.lastMonths;

/** For Choice: the periods of a chart. */
export const monthOptions = <T extends 1 | 3 | 6 | 12>(list: T[]): { value: T; label: string }[] =>
  list.map((value) => ({ value, label: T.dates.periods[value] }));

/** "dziś", "od 3 dni": how long ago the term of a reminder was. */
export const sinceTerm = T.dates.sinceTerm;
