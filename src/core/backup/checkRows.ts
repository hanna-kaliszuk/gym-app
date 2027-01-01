/*
 * What a backup may contain. Restoring replaces all data, so a file that is damaged or made to
 * do harm must be refused before anything is saved: every field the app uses has to have the
 * right type and a sensible value. (Texts are only ever shown as text, never run as code.)
 */

type Check = (v: unknown) => boolean;

const MAX_TEXT = 2000;
/** The latest moment a Date can hold; anything beyond it makes showing a date fail. */
const MAX_TIME = 8.64e15;

const text: Check = (v) => typeof v === 'string' && v.length <= MAX_TEXT;
const id: Check = (v) => text(v) && v !== '';
const bool: Check = (v) => typeof v === 'boolean';
const num: Check = (v) => typeof v === 'number' && Number.isFinite(v);
const whole =
  (min: number, max: number): Check =>
  (v) => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
const time: Check = (v) => num(v) && (v as number) >= 0 && (v as number) <= MAX_TIME;
const day: Check = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const weekday = whole(0, 6);
/** The screen draws one row per set. */
const setCount = whole(0, 1000);

const oneOf =
  (...values: unknown[]): Check =>
  (v) => values.includes(v);
const optional =
  (check: Check): Check =>
  (v) => v === undefined || check(v);
const nullable =
  (check: Check): Check =>
  (v) => v === null || check(v);
const list =
  (check: Check): Check =>
  (v) => Array.isArray(v) && v.every(check);

type Fields = Record<string, Check>;
const object =
  (fields: Fields): Check =>
  (v) => typeof v === 'object' && v !== null && wrongField(v as Record<string, unknown>, fields) === null;

function wrongField(row: Record<string, unknown>, fields: Fields): string | null {
  for (const [name, check] of Object.entries(fields)) if (!check(row[name])) return name;
  return null;
}

const FIELDS = {
  exercises: {
    id,
    name: text,
    type: oneOf('weight', 'assisted', 'bodyweight', 'time'),
    unilateral: optional(bool),
    lower: num,
    upper: num,
    increment: num,
    startLoad: optional(num),
    archived: bool,
    archivedAt: optional(time),
    createdAt: optional(time),
  },
  plans: {
    id,
    name: text,
    weekdays: list(weekday),
    items: list(object({ exerciseId: id, sets: setCount, restSec: num })),
    createdAt: optional(time),
    archived: optional(bool),
    archivedAt: optional(time),
  },
  sessions: {
    id,
    planId: optional(nullable(id)),
    planName: text,
    inQueue: optional(bool),
    queueWeekday: optional(nullable(weekday)),
    status: oneOf('active', 'done'),
    endedEarly: optional(bool),
    startedAt: time,
    endedAt: optional(time),
    warmupStartedAt: optional(time),
    warmupEndedAt: optional(time),
    exercises: list(
      object({
        exerciseId: id,
        plannedSets: setCount,
        restSec: num,
        target: object({ load: nullable(num), value: num }),
        setValues: optional(list(num)),
        firstTime: optional(bool),
        skipped: optional(bool),
        addedLater: optional(bool),
        startedAt: optional(time),
        endedAt: optional(time),
      }),
    ),
    live: optional(
      object({
        exIdx: whole(0, 10_000),
        phase: oneOf('warmup', 'ready', 'set', 'entry', 'rest'),
        since: time,
        setStartedAt: optional(time),
        restSec: optional(num),
        extra: optional(bool),
        chosen: optional(object({ exIdx: whole(0, 10_000), load: nullable(num) })),
      }),
    ),
    setsDeleted: optional(bool),
    addedLater: optional(bool),
    hourUnknown: optional(bool), // not used any more, but older copies have it
    pauses: optional(list(object({ from: time, to: optional(time) }))),
  },
  sets: {
    id,
    sessionId: id,
    exerciseId: id,
    idx: whole(0, 100_000),
    startedAt: optional(time),
    endedAt: time,
    load: nullable(num),
    value: num,
    side: optional(oneOf('L', 'P')),
    restBeforeSec: optional(nullable(num)),
    addedLater: optional(bool),
  },
  activities: { id, name: text, weekdays: list(weekday), durationMin: optional(num), onceOn: optional(day), archived: bool, inArchive: optional(bool), archivedAt: optional(time) },
  activityChecks: { activityId: id, date: day, checkedAt: optional(time) },
  metrics: { id, name: text, unit: oneOf('kg', 'cm'), builtin: optional(bool), archived: optional(bool), order: num },
  measurements: { id, metricId: id, date: day, value: num },
  photos: {
    id,
    date: day,
    pose: oneOf('front', 'side', 'back'),
    // The app only ever saves JPEG; other types (e.g. SVG or HTML) could carry code.
    mime: oneOf('image/jpeg'),
    width: num,
    height: num,
    rev: optional(num),
    crop: optional(object({ x: num, y: num, zoom: num })), // not in older copies
  },
  settings: { key: id },
} satisfies Record<string, Fields>;

export type TableName = keyof typeof FIELDS;

/** Name of the first field that is missing or wrong, or null if the row is fine. */
export function findWrongField(table: TableName, row: Record<string, unknown>): string | null {
  const wrong = wrongField(row, FIELDS[table]);
  if (wrong) return wrong;
  // An unfinished workout opens by itself: it must know where it stopped.
  if (table === 'sessions' && row.status === 'active') {
    const live = row.live as { exIdx: number } | undefined;
    if (!live || live.exIdx >= Math.max(1, (row.exercises as unknown[]).length)) return 'live';
  }
  return null;
}

const positive: Check = (v) => num(v) && (v as number) > 0;
const BODY_GOAL: Fields = {
  metricId: id,
  start: nullable(positive),
  target: nullable(positive),
  startDate: nullable(day),
  endDate: nullable(day),
  // Only in data from before 2026-12-31.2, when the app asked about the goal in windows; no longer used.
  reachedSeen: optional(bool),
  lateSeen: optional(bool),
};

const PAST_GOAL: Fields = { ...BODY_GOAL, target: positive, finishedOn: day, reached: bool, id: optional(id), months: optional(oneOf(1, 3, 6, 12)) };

/** Settings that go into a backup, by key. Others (e.g. the time of the last export) are left out. */
const SETTINGS: Record<string, Check> = {
  theme: oneOf('light', 'dark'),
  exerciseChart: object({ months: oneOf(1, 3, 6, 12), exerciseId: nullable(id) }),
  calendarMonths: oneOf(1, 3, 6),
  bodyGoal: object(BODY_GOAL),
  lastBodyGoal: object(PAST_GOAL),
  pastBodyGoals: (v) => list(object({ ...PAST_GOAL, id }))(v) && (v as unknown[]).length <= 5000,
  bodyMonths: oneOf(1, 3, 6, 12),
  bodyReminders: object({ measurements: oneOf(1, 2, 4, null), photos: oneOf(1, 2, 4, null) }),
  queueReset: object({ from: time, planId: id, weekday }),
  weekGoals: (v) => list(object({ from: nullable(day), goal: whole(0, 7) }))(v) && (v as unknown[]).length <= 5000,
};

export const isKnownSetting = (row: Record<string, unknown>): boolean =>
  typeof row.key === 'string' && Object.hasOwn(SETTINGS, row.key) && SETTINGS[row.key]!(row.value);

export const isTime = time;

/** JPEG files start with these bytes. */
export const isJpeg = (b: Uint8Array): boolean => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
