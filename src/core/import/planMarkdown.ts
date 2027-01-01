import type { ExerciseType, Weekday } from '../db/types';
import { parseNumber } from '../domain/numbers';
import { REST_LIMITS, SETS_LIMITS } from '../domain/planDraft';

export interface ParsedExercise {
  name: string;
  type: ExerciseType;
  unilateral: boolean;
  lower: number;
  upper: number;
  increment: number;
  startLoad?: number;
}

export interface ParsedPlanItem {
  exercise: ParsedExercise;
  sets: number;
  restSec: number;
}

export interface ParsedPlan {
  name: string;
  /** undefined = the file has no days for this plan. */
  weekdays?: Weekday[];
  items: ParsedPlanItem[];
}

export interface ParsedActivity {
  name: string;
  weekdays: Weekday[];
  durationMin?: number;
}

export interface ParseIssue {
  line: number;
  message: string;
}

export interface ParsedPlanFile {
  plans: ParsedPlan[];
  /** Unique exercises in order of first appearance. */
  exercises: ParsedExercise[];
  activities: ParsedActivity[];
  errors: ParseIssue[];
  warnings: ParseIssue[];
}

/** Lowercase, no Polish diacritics, single spaces — for matching headers, days, types and names. */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Key for matching exercises / plans / activities by name (case- and diacritic-insensitive). */
export const nameKey = normalize;

const DAYS: Record<string, Weekday> = {
  poniedzialek: 0, pon: 0, pn: 0,
  wtorek: 1, wt: 1,
  sroda: 2, sr: 2,
  czwartek: 3, czw: 3,
  piatek: 4, pt: 4,
  sobota: 5, sob: 5,
  niedziela: 6, nd: 6, niedz: 6,
};

const TYPES: Record<string, ExerciseType> = {
  ciezar: 'weight',
  wspomaganie: 'assisted',
  powtorzenia: 'bodyweight',
  czas: 'time',
};

export function parseWeekday(s: string): Weekday | null {
  return DAYS[normalize(s).replace(/\.$/, '')] ?? null;
}

interface TableRow {
  line: number;
  cells: string[];
}

interface Table {
  headers: string[];
  rows: TableRow[];
}

function splitRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|')) s = s.slice(0, -1);
  return s.split('|').map((c) => c.trim());
}

/** The line of dashes under the headers. Without spaces first: a long run of them would take the pattern very long. */
const isSeparator = (line: string) => /^\|?:?-{2,}:?(\|:?-{2,}:?)*\|?$/.test(line.replace(/\s+/g, ''));

/** As in backups (checkRows.ts): what is imported must also come back from a backup. */
const MAX_NAME = 2000;

function readTables(text: string): Table[] {
  const lines = text.split(/\r?\n/);
  const tables: Table[] = [];
  let i = 0;
  while (i < lines.length) {
    const header = lines[i]!;
    const sep = lines[i + 1];
    if (header.trim().startsWith('|') && sep && isSeparator(sep)) {
      const table: Table = { headers: splitRow(header).map(normalize), rows: [] };
      i += 2;
      while (i < lines.length && lines[i]!.trim().startsWith('|')) {
        table.rows.push({ line: i + 1, cells: splitRow(lines[i]!) });
        i++;
      }
      tables.push(table);
    } else {
      i++;
    }
  }
  return tables;
}

const UNILATERAL_RE = /\(\s*jednostronne\s*\)/i;
const START_RE = /\(\s*start\s*(?:ok\.?|około)?\s*([\d.,]+)\s*kg\s*\)/i;

/** Strips the `(jednostronne)` and `(start ok. N kg)` annotations from a name. */
export function parseExerciseName(raw: string): { name: string; unilateral: boolean; startLoad?: number } {
  // Single spaces from the start: the patterns below would take very long on a long run of them.
  let name = raw.replace(/\s+/g, ' ');
  const unilateral = UNILATERAL_RE.test(name);
  name = name.replace(UNILATERAL_RE, ' ');
  let startLoad: number | undefined;
  const m = START_RE.exec(name);
  if (m) {
    startLoad = parseNumber(m[1]!) ?? undefined;
    name = name.replace(START_RE, ' ');
  }
  let end = name.length;
  while (end > 0 && /[\s,;]/.test(name[end - 1]!)) end--;
  name = name.slice(0, end).replace(/\s+/g, ' ').trim();
  return startLoad === undefined ? { name, unilateral } : { name, unilateral, startLoad };
}

function parseRange(s: string): { lower: number; upper: number } | null {
  const m = /^(\d+)\s*[-–—]\s*(\d+)\s*(s|sek\.?|sekund)?$/i.exec(s.trim());
  if (!m) return null;
  return { lower: Number(m[1]), upper: Number(m[2]) };
}

function parseKg(s: string): number | null {
  const m = /^([\d.,]+)\s*(kg)?$/i.exec(s.trim());
  return m ? parseNumber(m[1]!) : null;
}

/** "150 s", "150", "2 min", "2:30" → seconds. */
function parseRest(s: string): number | null {
  const t = s.trim().toLowerCase();
  let m = /^(\d+):(\d{2})$/.exec(t);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = /^([\d.,]+)\s*min$/.exec(t);
  if (m) {
    const n = parseNumber(m[1]!);
    return n === null ? null : Math.round(n * 60);
  }
  m = /^(\d+)\s*(s|sek\.?)?$/.exec(t);
  return m ? Number(m[1]) : null;
}

function parseMinutes(s: string): number | undefined | null {
  const t = s.trim();
  if (!t) return undefined;
  const m = /^(\d+)\s*(min)?$/i.exec(t);
  return m ? Number(m[1]) : null;
}

function col(headers: string[], ...names: string[]): number {
  return headers.findIndex((h) => names.includes(h));
}

/** Parses a plan file (format: docs/plan-format.md). Never throws; problems go to `errors`. */
export function parsePlanMarkdown(text: string): ParsedPlanFile {
  const errors: ParseIssue[] = [];
  const warnings: ParseIssue[] = [];
  const plans = new Map<string, ParsedPlan>();
  const exercises = new Map<string, ParsedExercise>();
  const activities = new Map<string, ParsedActivity>();
  const dayRows: { plan: string; weekday: Weekday; line: number }[] = [];

  for (const table of readTables(text)) {
    const h = table.headers;

    if (h.includes('cwiczenie')) {
      const c = {
        plan: col(h, 'plan'),
        name: col(h, 'cwiczenie'),
        sets: col(h, 'serie'),
        limit: col(h, 'limit', 'zakres'),
        inc: col(h, 'skok'),
        type: col(h, 'typ'),
        rest: col(h, 'przerwa'),
      };
      const missing = Object.entries(c).filter(([, i]) => i < 0).map(([k]) => k);
      if (missing.length) {
        errors.push({ line: (table.rows[0]?.line ?? 2) - 2, message: `Brak kolumn w tabeli planów: ${missing.join(', ')}` });
        continue;
      }
      for (const { line, cells } of table.rows) {
        const get = (i: number) => cells[i] ?? '';
        const planName = get(c.plan);
        const rawName = get(c.name);
        if (!planName || !rawName) {
          errors.push({ line, message: 'Brak nazwy planu lub ćwiczenia' });
          continue;
        }
        if (planName.length > MAX_NAME || rawName.length > MAX_NAME) {
          errors.push({ line, message: 'Za długa nazwa planu lub ćwiczenia' });
          continue;
        }
        const { name, unilateral, startLoad } = parseExerciseName(rawName);
        if (!name) {
          errors.push({ line, message: `Brak nazwy ćwiczenia: „${rawName}” to sam dopisek` });
          continue;
        }
        const type = TYPES[normalize(get(c.type))];
        const range = parseRange(get(c.limit));
        const increment = parseKg(get(c.inc));
        const sets = Number(get(c.sets));
        const restSec = parseRest(get(c.rest));

        // The same limits as in the app: otherwise the next change of the plan would quietly cut the values.
        const problems: string[] = [];
        if (!type) problems.push(`nieznany typ „${get(c.type)}” (ciężar, wspomaganie, powtórzenia, czas)`);
        if (!range) problems.push(`zły limit „${get(c.limit)}” (np. 8-12 albo 30-45 s)`);
        else if (range.lower > range.upper) problems.push('dolny limit większy od górnego');
        else if (range.lower < 1) problems.push('dolny limit musi być co najmniej 1');
        if (increment === null) problems.push(`zły skok „${get(c.inc)}” (np. 2,5 kg)`);
        else if (increment <= 0) problems.push('skok musi być większy od 0');
        if (!Number.isInteger(sets) || sets < SETS_LIMITS.min || sets > SETS_LIMITS.max)
          problems.push(`zła liczba serii „${get(c.sets)}” (od ${SETS_LIMITS.min} do ${SETS_LIMITS.max})`);
        if (restSec === null) problems.push(`zła przerwa „${get(c.rest)}” (np. 150 s)`);
        else if (restSec > REST_LIMITS.max) problems.push(`za długa przerwa „${get(c.rest)}” (najwyżej ${REST_LIMITS.max / 60} min)`);
        if (problems.length) {
          errors.push({ line, message: `${name}: ${problems.join('; ')}` });
          continue;
        }

        const parsed: ParsedExercise = {
          name,
          type: type!,
          unilateral,
          lower: range!.lower,
          upper: range!.upper,
          increment: increment!,
          ...(startLoad !== undefined ? { startLoad } : {}),
        };
        const key = nameKey(name);
        let exercise = exercises.get(key);
        if (!exercise) {
          exercise = parsed;
          exercises.set(key, exercise);
        } else if (
          exercise.type !== parsed.type ||
          exercise.lower !== parsed.lower ||
          exercise.upper !== parsed.upper ||
          exercise.increment !== parsed.increment ||
          exercise.unilateral !== parsed.unilateral
        ) {
          warnings.push({ line, message: `${name}: inne ustawienia niż wcześniej w pliku — użyto pierwszych` });
        }

        const planKey = nameKey(planName);
        let plan = plans.get(planKey);
        if (!plan) {
          plan = { name: planName, items: [] };
          plans.set(planKey, plan);
        }
        if (plan.items.some((i) => i.exercise === exercise)) {
          errors.push({ line, message: `${name}: to ćwiczenie jest już w planie „${plan.name}”` });
          continue;
        }
        plan.items.push({ exercise, sets, restSec: restSec! });
      }
    } else if (h.includes('plan') && (h.includes('dzien') || h.includes('dni'))) {
      const cp = col(h, 'plan');
      const cd = col(h, 'dzien', 'dni');
      for (const { line, cells } of table.rows) {
        // One day, or several: "czwartek, niedziela".
        for (const day of (cells[cd] ?? '').split(',')) {
          const weekday = parseWeekday(day);
          if (weekday === null) errors.push({ line, message: `Nieznany dzień „${day.trim()}”` });
          else dayRows.push({ plan: cells[cp] ?? '', weekday, line });
        }
      }
    } else if (h.includes('aktywnosc')) {
      const cd = col(h, 'dzien');
      const cn = col(h, 'aktywnosc');
      const ct = col(h, 'czas');
      for (const { line, cells } of table.rows) {
        const name = (cells[cn] ?? '').trim();
        const weekday = parseWeekday(cells[cd] ?? '');
        const durationMin = ct >= 0 ? parseMinutes(cells[ct] ?? '') : undefined;
        if (!name) {
          errors.push({ line, message: 'Brak nazwy aktywności' });
          continue;
        }
        if (name.length > MAX_NAME) {
          errors.push({ line, message: 'Za długa nazwa aktywności' });
          continue;
        }
        if (weekday === null) {
          errors.push({ line, message: `${name}: nieznany dzień „${cells[cd] ?? ''}”` });
          continue;
        }
        if (durationMin === null || durationMin === 0) {
          errors.push({ line, message: `${name}: zły czas „${cells[ct] ?? ''}” (np. 35 min)` });
          continue;
        }
        const key = `${nameKey(name)}|${durationMin ?? ''}`;
        const a = activities.get(key);
        if (a) {
          if (!a.weekdays.includes(weekday)) a.weekdays.push(weekday);
        } else {
          activities.set(key, durationMin === undefined ? { name, weekdays: [weekday] } : { name, weekdays: [weekday], durationMin });
        }
      }
    }
  }

  for (const { plan, weekday, line } of dayRows) {
    const p = plans.get(nameKey(plan));
    if (p) p.weekdays = [...new Set([...(p.weekdays ?? []), weekday])].sort((a, b) => a - b);
    else warnings.push({ line, message: `Dni: nie ma planu „${plan}” w pliku` });
  }
  for (const a of activities.values()) a.weekdays.sort((x, y) => x - y);

  if (plans.size === 0 && activities.size === 0 && errors.length === 0) {
    errors.push({ line: 1, message: 'Nie znaleziono tabeli planów ani aktywności' });
  }

  return {
    plans: [...plans.values()],
    exercises: [...exercises.values()],
    activities: [...activities.values()],
    errors,
    warnings,
  };
}
