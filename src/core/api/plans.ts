import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import * as p from '../db/plans';
import { proposeTarget } from '../db/repo';
import type { PlanDraft } from '../domain/planDraft';
import type { ProposedTarget } from '../domain/progression';
import type { Activity, Exercise, Plan, PlanItem, Session, Weekday } from '../db/types';
import { normalize } from '../import/planMarkdown';
import { weekdayOf } from '../domain/dates';
import { planTime, type PlanTime } from '../domain/planTime';
import { plansByDay, plansOn, trainedOn } from '../domain/queue';

// --- Plans -------------------------------------------------------------------------------------

export interface WeekPlans {
  plans: { plan: Plan; time: PlanTime }[];
  /** The plans of each day, Monday first, in the order of the queue. */
  days: { weekday: Weekday; plans: Plan[] }[];
  /** `done` = there was a workout today. */
  today: { weekday: Weekday; done: boolean };
}

const WEEK: Weekday[] = [0, 1, 2, 3, 4, 5, 6];

/** The main screen of Plany. `date` = today ('YYYY-MM-DD'): with a new day the data is read again. */
export function useWeekPlans(date: string): WeekPlans | undefined {
  return useLiveQuery(async () => {
    const [plans, sessions] = [await p.activePlans(db), await db.sessions.toArray()];
    const now = new Date();
    return {
      plans: plans.map((plan) => ({ plan, time: planTime(plan.id, sessions) })),
      days: WEEK.map((weekday) => ({ weekday, plans: plansOn(plans, weekday) })),
      today: { weekday: weekdayOf(now), done: trainedOn(sessions, now) },
    };
  }, [date]);
}

/** All plans in the order of their days, each with the time it usually takes. */
export function usePlanTimes(): { plan: Plan; time: PlanTime }[] | undefined {
  return useLiveQuery(async () => {
    const [plans, sessions] = [await p.activePlans(db), await db.sessions.toArray()];
    return plansByDay(plans).map((plan) => ({ plan, time: planTime(plan.id, sessions) }));
  });
}

/** One day of the week: what is on it, and what could be added to it. */
export interface DayPlans {
  /** In the order of the queue. */
  plans: { plan: Plan; time: PlanTime }[];
  otherPlans: Plan[];
  /** By name. */
  activities: Activity[];
  otherActivities: Activity[];
}

export function useDayPlans(day: Weekday): DayPlans | undefined {
  return useLiveQuery(async () => buildDayPlans(day, await p.activePlans(db), await db.sessions.toArray(), await p.activeActivities(db)), [day]);
}

export function buildDayPlans(day: Weekday, plans: Plan[], sessions: Session[], activities: Activity[]): DayPlans {
  return {
    plans: plansOn(plans, day).map((plan) => ({ plan, time: planTime(plan.id, sessions) })),
    otherPlans: plansByDay(plans).filter((plan) => !plan.weekdays.includes(day)),
    activities: activities.filter((a) => a.weekdays.includes(day)).sort((a, b) => a.name.localeCompare(b.name, 'pl')),
    otherActivities: activities.filter((a) => !a.weekdays.includes(day)),
  };
}

export interface PlanEditorData {
  plan: Plan;
  time: PlanTime;
  /** `index` = position in the plan (for moving/changing); items whose exercise is gone are left out. */
  items: { item: PlanItem; index: number; exercise: Exercise; target: ProposedTarget }[];
  /** The plan is in an unfinished workout — its order cannot change now. */
  locked: boolean;
}

/** `undefined` while loading, `null` if the plan does not exist. */
export function usePlanEditor(planId: string): PlanEditorData | null | undefined {
  return useLiveQuery(async () => {
    const plan = await db.plans.get(planId);
    if (!plan) return null;
    const exercises = new Map((await db.exercises.toArray()).map((e) => [e.id, e]));
    const items: PlanEditorData['items'] = [];
    for (const [index, item] of plan.items.entries()) {
      const exercise = exercises.get(item.exerciseId);
      if (exercise) items.push({ item, index, exercise, target: await proposeTarget(db, exercise, item.sets) });
    }
    const active = await db.sessions.where('status').equals('active').first();
    return { plan, time: planTime(planId, await db.sessions.toArray()), items, locked: active?.planId === planId };
  }, [planId]);
}

/** Creates a plan (unique name) with its days and exercises, all at once. Throws with a Polish message. */
export const createPlan = ({ name, weekdays, items }: PlanDraft) => p.createPlan(db, name, weekdays, items);
/** Saves everything changed on the page of a plan. Throws with a Polish message. */
export const savePlan = (planId: string, draft: PlanDraft) => p.savePlan(db, planId, draft);
/** Can a plan have this name? A Polish message if not. `planId` = the plan that has it now. */
export const checkPlanName = async (name: string, planId?: string): Promise<string | null> =>
  p.validatePlanName(name, await db.plans.toArray(), planId);
export const renamePlan = (planId: string, name: string) => p.renamePlan(db, planId, name);
/** The workouts and exercises stay. */
export const deletePlan = (planId: string) => p.deletePlan(db, planId);
/** Off every list until it is restored; its workouts stay. Throws while its workout is in progress. */
export const archivePlan = (planId: string) => p.archivePlan(db, planId);
export const restorePlan = (planId: string) => p.restorePlan(db, planId);
/** Any number of days; none = outside the queue. */
export const setPlanWeekdays = (planId: string, weekdays: Weekday[]) => p.setPlanWeekdays(db, planId, weekdays);
/** Also on this day; its other days stay. */
export const addPlanToDay = (planId: string, day: Weekday) => p.addPlanToDay(db, planId, day);
/** Its other days stay; without any it is one of the extra plans. */
export const removePlanFromDay = (planId: string, day: Weekday) => p.removePlanFromDay(db, planId, day);
export const addExerciseToPlan = (planId: string, exerciseId: string) => p.addPlanItem(db, planId, exerciseId);
export const movePlanItem = (planId: string, from: number, to: number) => p.movePlanItem(db, planId, from, to);
export const updatePlanItem = (planId: string, index: number, changes: { sets?: number; restSec?: number }) =>
  p.updatePlanItem(db, planId, index, changes);
export const removePlanItem = (planId: string, index: number) => p.removePlanItem(db, planId, index);

// --- Exercises -----------------------------------------------------------------------------------

export type { ExerciseInput } from '../db/plans';

/** What the next workout with this many sets of the exercise would ask for. */
export function useNextTarget(exercise: Exercise, sets: number): ProposedTarget | undefined {
  return useLiveQuery(() => proposeTarget(db, exercise, sets), [exercise, sets]);
}

/** One exercise. `undefined` while loading (or no id), `null` if it does not exist. */
export function useExercise(id: string | undefined): Exercise | null | undefined {
  return useLiveQuery(async () => (id ? ((await db.exercises.get(id)) ?? null) : null), [id]);
}

/** All exercises by name, and (when picking for a plan) that plan. */
export function useExerciseLibrary(pickForPlanId?: string): { exercises: Exercise[]; plan: Plan | undefined } | undefined {
  return useLiveQuery(
    async () => ({
      exercises: (await db.exercises.toArray()).sort((a, b) => a.name.localeCompare(b.name)),
      plan: pickForPlanId ? await db.plans.get(pickForPlanId) : undefined,
    }),
    [pickForPlanId],
  );
}

/** Search as in the import: case, spaces and Polish letters do not matter. */
export function matchesSearch(name: string, query: string): boolean {
  const q = normalize(query);
  return !q || normalize(name).includes(q);
}

/** For the exercise form and questions: all plans, plans using the exercise, whether it has history or is being trained now. */
export function useExerciseUsage(exerciseId: string | undefined) {
  return useLiveQuery(
    async () => ({
      plans: await p.activePlans(db),
      usedIn: exerciseId ? (await p.plansUsing(db, exerciseId)).map((x) => x.name) : [],
      hasHistory: exerciseId ? await p.hasHistory(db, exerciseId) : false,
      inActiveWorkout: exerciseId ? await p.inActiveWorkout(db, exerciseId) : false,
    }),
    [exerciseId],
  );
}

/** `id` only when saved; `errors` (Polish) by field, empty when saved. */
export interface SavedExercise {
  id?: string;
  errors: Partial<Record<keyof p.ExerciseInput, string>>;
}

/**
 * Saves a new exercise (optionally adding it to plans) or changes an existing one.
 * Throws if saving itself fails.
 */
export async function saveExercise(
  input: p.ExerciseInput,
  opts: { id?: string; addToPlanIds?: string[] } = {},
): Promise<SavedExercise> {
  const errors = p.validateExercise(input, await db.exercises.toArray(), opts.id);
  if (Object.keys(errors).length) return { errors };
  if (opts.id) await p.updateExercise(db, opts.id, input);
  const id = opts.id ?? (await p.createExercise(db, input, (opts.addToPlanIds ?? []).map((planId) => ({ planId })))).id;
  return { id, errors };
}

/** Hidden from the library and removed from plans; history and records stay. */
export const archiveExercise = (id: string) => p.archiveExercise(db, id);
export const restoreExercise = (id: string) => p.restoreExercise(db, id);
/** For good, with all its sets and records. Throws while it is in the unfinished workout. */
export const deleteExercise = (id: string) => p.deleteExercise(db, id);
