import type { Pause } from '../domain/pauses';
import type { PhotoCrop } from '../domain/photoCrop';

/** Weekday index, Monday-first: 0 = poniedziałek … 6 = niedziela. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/**
 * weight     – (a) ciężar i powtórzenia
 * assisted   – (b) wspomaganie i powtórzenia (less is better)
 * bodyweight – (c) powtórzenia, optional added load
 * time       – (d) sekundy, optional added load
 */
export type ExerciseType = 'weight' | 'assisted' | 'bodyweight' | 'time';

export interface Exercise {
  id: string;
  name: string;
  type: ExerciseType;
  unilateral: boolean;
  /** Lower / upper limit in reps (or seconds for `time`). */
  lower: number;
  upper: number;
  /** Load step in kg. */
  increment: number;
  /** Optional load pre-filled on the very first workout. */
  startLoad?: number;
  archived: boolean;
  /** When it was put in „Archiwum”; missing if before this was saved. */
  archivedAt?: number;
  createdAt: number;
}

export interface PlanItem {
  exerciseId: string;
  sets: number;
  restSec: number;
}

export interface Plan {
  id: string;
  name: string;
  /** Training days, Monday first; empty = no day (outside the queue). */
  weekdays: Weekday[];
  /** Ordered list — array order is exercise order. */
  items: PlanItem[];
  createdAt: number;
  /** In „Archiwum”: on no other list and outside the queue; its days and exercises wait. Missing = no. */
  archived?: boolean;
  /** When it was put in „Archiwum”; missing if before this was saved. */
  archivedAt?: number;
}

/** Load (kg) + value (reps, or seconds for `time`). */
export interface Target {
  load: number | null;
  value: number;
}

export interface SessionExercise {
  exerciseId: string;
  /** Planned sets, copied from the plan when the workout starts. */
  plannedSets: number;
  restSec: number;
  /** Fixed at workout start: the load for all sets and the value for the first one. */
  target: Target;
  /** Target value of every planned set. Missing in older workouts: `target` was for all sets. */
  setValues?: number[];
  /** True if this was the exercise's first-ever workout when the target was set. */
  firstTime: boolean;
  /** During the workout: not to be proposed. After it: no set was done. */
  skipped?: boolean;
  /** Not from the plan: put into the finished workout. */
  addedLater?: boolean;
  startedAt?: number;
  endedAt?: number;
}

export type SessionStatus = 'active' | 'done';

/**
 * warmup – warm-up running (since = warm-up start)
 * ready  – after warm-up, before the first set (since = warm-up end)
 * set    – a set is running (since = set start)
 * entry  – set ended, entering results; rest already counts (since = set end)
 * rest   – rest between sets/exercises (since = end of the last set)
 */
export type WorkoutPhase = 'warmup' | 'ready' | 'set' | 'entry' | 'rest';

/** Live state of an active workout, saved after every action so it can be resumed. */
export interface LiveState {
  /** Index into Session.exercises of the current exercise. */
  exIdx: number;
  phase: WorkoutPhase;
  /** Reference timestamp of the phase (see WorkoutPhase). */
  since: number;
  /** Start of the set being run or entered (phases set/entry). */
  setStartedAt?: number;
  /** Rest countdown length in seconds, incl. +10 s taps (phases entry/rest). */
  restSec?: number;
  /** The running/entered set is beyond the plan; in ready/rest: the coming one will be. */
  extra?: boolean;
  /** Load chosen during the rest for the coming set of that exercise (null = field cleared). */
  chosen?: { exIdx: number; load: number | null };
}

export interface Session {
  id: string;
  planId: string | null;
  planName: string;
  /** True only if the plan was next in the queue when started. */
  inQueue: boolean;
  /** The day whose turn it was in the queue; null outside the queue. */
  queueWeekday: Weekday | null;
  status: SessionStatus;
  endedEarly?: boolean;
  startedAt: number;
  endedAt?: number;
  warmupStartedAt?: number;
  warmupEndedAt?: number;
  exercises: SessionExercise[];
  /** Present while status = 'active'. */
  live?: LiveState;
  /** Sets of it were deleted with their exercise: it still counts as a workout, also with none left. */
  setsDeleted?: boolean;
  /**
   * Written down afterwards: the times of its sets only keep their order, so none may be shown or
   * counted. `endedAt` is there only if its length was typed in.
   */
  addedLater?: boolean;
  /** Pauses (time ranges); the last one is open while the workout is paused. */
  pauses?: Pause[];
}

/** Side of a set of a one-sided exercise: left or right (as shown: "lewa", "prawa"). */
export type Side = 'L' | 'P';

export interface SetLog {
  id: string;
  sessionId: string;
  exerciseId: string;
  /** 0-based set index within the exercise in that session. */
  idx: number;
  startedAt: number;
  endedAt: number;
  load: number | null;
  value: number;
  /** One-sided exercises only; missing in sets saved before sides were recorded. */
  side?: Side;
  /** Actual rest before this set, seconds (null for the first set). */
  restBeforeSec: number | null;
  /** Added to a finished workout: its times only keep the order, so none may be shown. */
  addedLater?: boolean;
}

export interface Activity {
  id: string;
  name: string;
  weekdays: Weekday[];
  durationMin?: number;
  /** One-off: only for this day ('YYYY-MM-DD'). Saved as archived, so it is on no other list. */
  onceOn?: string;
  /** On no list. Also a deleted one, kept for its past check-offs: see `inArchive`. */
  archived: boolean;
  /** Archived by the user, so it is in „Archiwum” and can come back. Missing: deleted, or a one-off. */
  inArchive?: boolean;
  /** When it was put in „Archiwum”; missing if before this was saved. */
  archivedAt?: number;
}

export interface ActivityCheck {
  activityId: string;
  /** Local date 'YYYY-MM-DD'. */
  date: string;
  checkedAt: number;
}

export interface Metric {
  id: string;
  name: string;
  unit: 'kg' | 'cm';
  builtin: boolean;
  archived: boolean;
  order: number;
}

export interface Measurement {
  id: string;
  metricId: string;
  date: string;
  value: number;
}

export type PhotoPose = 'front' | 'side' | 'back';

/**
 * Image bytes are stored as ArrayBuffers, not Blobs: WebKit refuses Blobs in IndexedDB in some
 * contexts (private browsing, some iOS versions) with "Error preparing Blob/File data".
 */
export interface Photo {
  id: string;
  /** 'YYYY-MM-DD' */
  date: string;
  pose: PhotoPose;
  /** 'image/jpeg' */
  mime: string;
  /** ≤ 2000 px on the longer side. */
  image: ArrayBuffer;
  /** ≤ 400 px on the longer side. */
  thumb: ArrayBuffer;
  width: number;
  height: number;
  /** Increases when the picture is replaced (so the screen shows the new one). */
  rev?: number;
  /** Which part is shown next to another photo; without it the middle. The picture itself stays whole. */
  crop?: PhotoCrop;
}

export interface Setting {
  key: string;
  value: unknown;
}
