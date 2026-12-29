import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import type { Exercise, Session, SetLog, Target } from '../db/types';
import * as w from '../db/workout';
import { changeTimes, type WorkoutTimes } from '../db/workoutTimes';
import { dateKey } from '../domain/dates';
import { parseNumber } from '../domain/numbers';
import { activeMs, pausedMs } from '../domain/pauses';
import { inPeriod, periodOf, type Period, type PeriodChoice } from '../domain/periods';
import { targetDuringWorkout, targetOfSet } from '../domain/progression';
import { recordSetIds } from '../domain/records';
import { countedWorkouts } from '../domain/weekSummary';
import { exerciseStatus, measuredValue, workoutView, type ExerciseStatus, type WorkoutView } from '../domain/workoutView';

/** The result of one set: load (kg; null only before it is known) and reps or seconds. */
export interface SetResult {
  load: number | null;
  value: number;
}

// --- Active workout ----------------------------------------------------------------------------

export interface WorkoutScreen {
  /** Phase, clocks, set numbers — see WorkoutView. */
  view: WorkoutView;
  /** Missing only if the exercise was deleted from the database. */
  exercise: Exercise | undefined;
  nextExercise: Exercise | undefined;
  /** Its sets already saved (when it was left in the middle), and the load for its coming set. */
  nextExerciseDone: SetLog[];
  nextExerciseLoad: number | null;
  /** All exercises of the workout in the order of the plan. */
  exercises: { index: number; name: string; status: ExerciseStatus; setsDone: number; plannedSets: number; current: boolean }[];
  /** Target of the current exercise's set that is coming, running or being entered. */
  target: Target;
  /** The same target if the set is saved with another load (null = not known). */
  targetWith: (load: number | null) => Target;
  /** Target of the set after it, shown behind the window while a set is being saved. */
  targetAfter: Target;
  /** Target of the next exercise's coming set. */
  nextExerciseTarget: Target | null;
  /** Pre-filled values for entering the set: the load chosen during the rest, used last, or proposed. */
  entryInitial: SetResult;
  /** The value was measured by the clock of the set (time exercises), so only the load is entered. */
  measured: boolean;
  /** The primary button starts a set of the next exercise. */
  startsNextExercise: boolean;
}

/**
 * The active-workout screen. `now` drives the clocks (pass a ticking time); everything is
 * computed from saved timestamps, so closing the app loses nothing.
 * `undefined` while loading, `null` if there is nothing to show.
 */
export function useWorkoutScreen(session: Session, now: number): WorkoutScreen | null | undefined {
  const data = useLiveQuery(
    async () => ({
      sets: await db.sets.where('sessionId').equals(session.id).toArray(),
      exercises: new Map((await db.exercises.toArray()).map((e) => [e.id, e])),
    }),
    [session.id],
  );
  if (!data) return undefined;
  const view = workoutView(session, data.sets, now);
  if (!view) return null;
  const chosenFor = (exIdx: number) => (view.chosen?.exIdx === exIdx ? view.chosen.load : null);
  const chosen = view.chosen?.exIdx === view.exIdx ? view.chosen : undefined;
  const usedLoad = view.setsDone[view.setsDone.length - 1]?.load;
  const exercise = data.exercises.get(view.exercise.exerciseId);
  const nextExercise = view.nextExercise ? data.exercises.get(view.nextExercise.exerciseId) : undefined;
  const setsOf = (exerciseId: string) => data.sets.filter((s) => s.exerciseId === exerciseId).sort((a, b) => a.idx - b.idx);
  const nextExerciseDone = view.nextExercise ? setsOf(view.nextExercise.exerciseId) : [];
  const targetOf = (index: number, load = chosenFor(view.exIdx)) =>
    exercise
      ? targetDuringWorkout(exercise, view.exercise, view.setsDone, index, load)
      : targetOfSet(view.exercise, index);
  const target = targetOf(view.setsDone.length);
  const measured = exercise ? measuredValue(exercise, view.setSec) : null;
  return {
    view,
    exercise,
    nextExercise,
    nextExerciseDone,
    nextExerciseLoad: nextExerciseDone.at(-1)?.load ?? view.nextExercise?.target.load ?? null,
    exercises: session.exercises.map((e, index) => ({
      index,
      name: data.exercises.get(e.exerciseId)?.name ?? '?',
      status: exerciseStatus(session, data.sets, index),
      setsDone: setsOf(e.exerciseId).length,
      plannedSets: e.plannedSets,
      current: index === (view.nextSetExIdx ?? view.exIdx),
    })),
    target,
    targetWith: (load) => targetOf(view.setsDone.length, load),
    targetAfter: targetOf(view.setsDone.length + 1),
    nextExerciseTarget:
      view.nextExercise && nextExercise
        ? targetDuringWorkout(nextExercise, view.nextExercise, nextExerciseDone, nextExerciseDone.length, chosenFor(view.nextExIdx!))
        : null,
    entryInitial: { load: chosen ? chosen.load : usedLoad !== undefined ? usedLoad : view.exercise.target.load, value: measured ?? target.value },
    measured: measured !== null,
    startsNextExercise: view.nextSetExIdx !== null && view.nextSetExIdx !== view.exIdx,
  };
}

// Every step of a workout. Times are taken at the moment of the call.
export const endWarmup = (sessionId: string) => w.endWarmup(db, sessionId, Date.now());
export const startSet = (sessionId: string, opts: { extra?: boolean } = {}) => w.startSet(db, sessionId, Date.now(), opts);
/** Load of the coming set, chosen during the rest; saved right away. null = not known. */
export const chooseLoad = (sessionId: string, load: number | null) => w.chooseLoad(db, sessionId, load);
export const endSet = (sessionId: string) => w.endSet(db, sessionId, Date.now());
export const saveSet = (sessionId: string, result: SetResult) => w.saveSet(db, sessionId, result);
/** +10 s to the current rest only. */
export const addRest = (sessionId: string) => w.addRest(db, sessionId);
export const skipExercise = (sessionId: string) => w.skipExercise(db, sessionId);
/** Goes to any exercise (index in the workout); the one left is proposed again later. */
export const goToExercise = (sessionId: string, exIdx: number) => w.goToExercise(db, sessionId, exIdx);
export const pauseWorkout = (sessionId: string) => w.pauseWorkout(db, sessionId, Date.now());
export const resumeWorkout = (sessionId: string) => w.resumeWorkout(db, sessionId, Date.now());
export const finishWorkout = (sessionId: string) => w.finishWorkout(db, sessionId, Date.now());
/** Throws the whole unfinished workout away (its sets too). */
export const discardWorkout = (sessionId: string) => w.discardWorkout(db, sessionId);
/** Deletes a finished workout; queue, proposals and records go back to how they were. */
export const deleteWorkout = (sessionId: string) => w.deleteWorkout(db, sessionId);
/** Corrects a saved set (during or after the workout). */
export const correctSet = (setId: string, result: SetResult) => w.updateSet(db, setId, result);
/** Takes off, corrects and adds sets of one exercise in a finished workout: all of it or nothing. Throws with a Polish message. */
export const changeSets = (sessionId: string, exerciseId: string, changes: w.SetChanges): Promise<void> => w.changeSets(db, sessionId, exerciseId, changes);
/** Changes when a finished workout was and how long it took. Throws with a Polish message, ready to show. */
export const changeWorkoutTimes = (sessionId: string, times: WorkoutTimes): Promise<void> => changeTimes(db, sessionId, times, Date.now());

// --- Entering a set ------------------------------------------------------------------------------

export interface SetEntryRules {
  /** The load field may stay empty (= 0 kg): bodyweight and time exercises. */
  loadOptional: boolean;
  /** What the second number is. */
  valueKind: 'reps' | 'seconds';
  /** ± step for the load (the exercise's increment) and for the value. */
  loadStep: number;
  valueStep: number;
}

export function setEntryRules(exercise: Exercise): SetEntryRules {
  return {
    loadOptional: exercise.type === 'bodyweight' || exercise.type === 'time',
    valueKind: exercise.type === 'time' ? 'seconds' : 'reps',
    loadStep: exercise.increment || 1,
    valueStep: exercise.type === 'time' ? 5 : 1,
  };
}

/** Checks what was typed ("42,5" or "42.5"). Errors are Polish, ready to show. */
export function checkSetEntry(
  exercise: Exercise,
  loadText: string,
  valueText: string,
): { ok: true; result: SetResult } | { ok: false; error: string; field: 'load' | 'value' } {
  const rules = setEntryRules(exercise);
  const value = parseNumber(valueText);
  const load = loadText.trim() === '' ? (rules.loadOptional ? 0 : null) : parseNumber(loadText);
  if (load === null || load < 0) return { ok: false, error: 'Wpisz ciężar', field: 'load' };
  if (value === null || value < 0 || !Number.isInteger(value))
    return { ok: false, error: `Wpisz ${rules.valueKind === 'seconds' ? 'sekundy' : 'powtórzenia'} (liczba całkowita)`, field: 'value' };
  return { ok: true, result: { load, value } };
}

// --- Finished workouts ---------------------------------------------------------------------------

export interface WorkoutSummaryView {
  session: Session;
  /** False for a workout written down afterwards: the times of its sets are not real. */
  timesKnown: boolean;
  /** Durations in seconds, always without pauses; null if not recorded. */
  totalSec: number | null;
  warmupSec: number | null;
  pausedSec: number;
  setCount: number;
  newRecordCount: number;
  exercises: {
    exercise: Exercise;
    skipped: boolean;
    /** Not from the plan: put into the finished workout. */
    addedLater: boolean;
    plannedSets: number;
    durationSec: number | null;
    sets: { set: SetLog; isRecord: boolean; /** Null for a set added later. */ durationSec: number | null; extra: boolean }[];
  }[];
}

export function buildWorkoutSummary(session: Session, sets: SetLog[], exercises: Map<string, Exercise>, records: Set<string>): WorkoutSummaryView {
  const secs = (a?: number, b?: number) => (a !== undefined && b !== undefined ? Math.round(activeMs(session.pauses, a, b) / 1000) : null);
  /** Without the time of other exercises done in between (the exercise was left and continued). */
  const exerciseSec = (se: Session['exercises'][number]) => {
    const visits: SetLog[][] = [];
    let previous: string | undefined;
    for (const s of sets.filter((x) => !x.addedLater).sort((a, b) => a.startedAt - b.startedAt)) {
      if (s.exerciseId === se.exerciseId) {
        if (previous === s.exerciseId) visits.at(-1)!.push(s);
        else visits.push([s]);
      }
      previous = s.exerciseId;
    }
    if (visits.length < 2) return secs(se.startedAt, se.endedAt);
    return visits.reduce((sum, v) => sum + secs(v[0]!.startedAt, v.at(-1)!.endedAt)!, 0);
  };
  return {
    session,
    timesKnown: !session.addedLater,
    totalSec: secs(session.startedAt, session.endedAt),
    warmupSec: secs(session.warmupStartedAt, session.warmupEndedAt),
    pausedSec: session.endedAt !== undefined ? Math.round(pausedMs(session.pauses, session.startedAt, session.endedAt) / 1000) : 0,
    setCount: sets.length,
    newRecordCount: sets.filter((s) => records.has(s.id)).length,
    exercises: session.exercises.flatMap((se) => {
      const exercise = exercises.get(se.exerciseId);
      if (!exercise) return [];
      const own = sets.filter((s) => s.exerciseId === se.exerciseId).sort((a, b) => a.idx - b.idx);
      return [
        {
          exercise,
          skipped: !!se.skipped,
          addedLater: !!se.addedLater,
          plannedSets: se.plannedSets,
          durationSec: session.addedLater ? null : exerciseSec(se),
          sets: own.map((set, i) => ({
            set,
            isRecord: records.has(set.id),
            durationSec: set.addedLater ? null : secs(set.startedAt, set.endedAt),
            extra: i >= se.plannedSets,
          })),
        },
      ];
    }),
  };
}

/** One workout's summary. `undefined` while loading, `null` if it does not exist. */
export function useWorkoutSummary(sessionId: string): WorkoutSummaryView | null | undefined {
  return useLiveQuery(async () => {
    const session = await db.sessions.get(sessionId);
    if (!session) return null;
    const sets = await db.sets.where('sessionId').equals(sessionId).toArray();
    const exercises = new Map((await db.exercises.toArray()).map((e) => [e.id, e]));
    const records = new Set<string>();
    for (const se of session.exercises) {
      const ex = exercises.get(se.exerciseId);
      if (!ex) continue;
      const history = await db.sets.where('[exerciseId+endedAt]').between([ex.id, -Infinity], [ex.id, Infinity]).toArray();
      for (const id of recordSetIds(ex.type, history)) records.add(id);
    }
    return buildWorkoutSummary(session, sets, exercises, records);
  }, [sessionId]);
}

export interface WorkoutHistoryItem {
  session: Session;
  setCount: number;
  /** Counts as a workout in the calendar and the weekly goal (see countedWorkouts). */
  counts: boolean;
}

/** All finished workouts, newest first — also ones without any set. */
export function buildWorkoutHistory(sessions: Session[], sets: Pick<SetLog, 'sessionId'>[]): WorkoutHistoryItem[] {
  const setCounts = new Map<string, number>();
  for (const s of sets) setCounts.set(s.sessionId, (setCounts.get(s.sessionId) ?? 0) + 1);
  const counted = new Set(countedWorkouts(sessions, sets).map((s) => s.id));
  return sessions
    .filter((s) => s.status === 'done')
    .sort((a, b) => b.startedAt - a.startedAt)
    .map((session) => ({ session, setCount: setCounts.get(session.id) ?? 0, counts: counted.has(session.id) }));
}

export function useWorkoutHistory(): WorkoutHistoryItem[] | undefined {
  return useLiveQuery(async () => buildWorkoutHistory(await db.sessions.toArray(), await db.sets.toArray()));
}

export interface PeriodWorkouts {
  period: Period;
  /** Every finished workout of the period, newest first; also ones without sets, so they can be deleted. */
  listed: WorkoutHistoryItem[];
  /** How many of them count. */
  count: number;
  /** Those that count, by day ('YYYY-MM-DD'), newest first. */
  byDay: Map<string, WorkoutHistoryItem[]>;
  /** Start of the first finished workout ever; null before it. */
  oldest: number | null;
}

/** The workouts of one period, out of the whole history (newest first). */
export function workoutsInPeriod(history: WorkoutHistoryItem[], choice: PeriodChoice, now: Date): PeriodWorkouts {
  const period = periodOf(choice, now);
  const listed = history.filter((h) => inPeriod(period, h.session.startedAt));
  const counted = listed.filter((h) => h.counts);
  const byDay = new Map<string, WorkoutHistoryItem[]>();
  for (const h of counted) {
    const key = dateKey(new Date(h.session.startedAt));
    byDay.set(key, [...(byDay.get(key) ?? []), h]);
  }
  return { period, listed, count: counted.length, byDay, oldest: history[history.length - 1]?.session.startedAt ?? null };
}

/** Filtered outside the query, so another period shows at once, without an empty moment. */
export function usePeriodWorkouts(choice: PeriodChoice): PeriodWorkouts | undefined {
  const history = useWorkoutHistory();
  return history && workoutsInPeriod(history, choice, new Date());
}
