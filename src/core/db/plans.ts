import type { GymDB } from './db';
import { newId } from './db';
import { dateKey } from '../domain/dates';
import type { Activity, Exercise, ExerciseType, Plan, PlanItem, Weekday } from './types';
import { nameKey } from '../import/planMarkdown';
import { newItem, orderChanged, sortedDays, usableItems, type PlanDraft } from '../domain/planDraft';

/*
 * Editing plans, the exercise library and activities (spec §4 Plan, §9).
 * Exercises are separate entities; plans only reference them (spec §5).
 */

// --- Exercises ----------------------------------------------------------------------------

export interface ExerciseInput {
  name: string;
  type: ExerciseType;
  unilateral: boolean;
  lower: number;
  upper: number;
  increment: number;
  startLoad?: number;
}

/** Validation messages (Polish), keyed by field. Empty object = valid. */
export function validateExercise(
  input: ExerciseInput,
  existing: Pick<Exercise, 'id' | 'name'>[],
  selfId?: string,
): Partial<Record<keyof ExerciseInput, string>> {
  const e: Partial<Record<keyof ExerciseInput, string>> = {};
  const name = input.name.trim();
  if (!name) e.name = 'Podaj nazwę';
  else if (existing.some((x) => x.id !== selfId && nameKey(x.name) === nameKey(name)))
    e.name = 'Ćwiczenie o tej nazwie już istnieje';
  if (!Number.isInteger(input.lower) || input.lower < 1) e.lower = 'Dolny limit: liczba całkowita ≥ 1';
  if (!Number.isInteger(input.upper) || input.upper < 1) e.upper = 'Górny limit: liczba całkowita ≥ 1';
  else if (!e.lower && input.upper < input.lower) e.upper = 'Górny limit nie może być mniejszy od dolnego';
  if (!Number.isFinite(input.increment) || input.increment <= 0) e.increment = 'Skok musi być większy od 0';
  if (input.startLoad !== undefined && (!Number.isFinite(input.startLoad) || input.startLoad < 0))
    e.startLoad = 'Ciężar startowy nie może być ujemny';
  return e;
}

function clean(input: ExerciseInput): ExerciseInput {
  const out: ExerciseInput = { ...input, name: input.name.trim().replace(/\s+/g, ' ') };
  if (out.startLoad === undefined) delete out.startLoad;
  return out;
}

async function assertValid(db: GymDB, input: ExerciseInput, selfId?: string) {
  const errors = validateExercise(input, await db.exercises.toArray(), selfId);
  const first = Object.values(errors)[0];
  if (first) throw new Error(first);
}

export interface NewItemSettings {
  planId: string;
  sets?: number;
  restSec?: number;
}

/** Creates an exercise and optionally adds it to any plans ("Nowe ćwiczenie można dodać do dowolnego planu"). */
export async function createExercise(db: GymDB, input: ExerciseInput, addTo: NewItemSettings[] = []): Promise<Exercise> {
  return db.transaction('rw', [db.exercises, db.plans], async () => {
    await assertValid(db, input);
    const ex: Exercise = { id: newId(), ...clean(input), archived: false, createdAt: Date.now() };
    await db.exercises.add(ex);
    for (const a of addTo) await addPlanItem(db, a.planId, ex.id, a.sets, a.restSec);
    return ex;
  });
}

/** Edits an exercise. History is untouched; new limits apply from the next proposal. */
export async function updateExercise(db: GymDB, id: string, input: ExerciseInput): Promise<void> {
  await db.transaction('rw', db.exercises, async () => {
    await assertValid(db, input, id);
    const c = clean(input);
    const current = await db.exercises.get(id);
    if (!current) throw new Error('Nie ma takiego ćwiczenia');
    const { startLoad: _old, ...rest } = current;
    await db.exercises.put({ ...rest, ...c });
  });
}

/** Plans that contain the exercise (for the archive confirmation). */
export async function plansUsing(db: GymDB, exerciseId: string): Promise<Plan[]> {
  return (await db.plans.toArray()).filter((p) => p.items.some((i) => i.exerciseId === exerciseId));
}

/** Archives an exercise: hidden from the library and removed from plans; its history stays. */
export async function archiveExercise(db: GymDB, id: string): Promise<void> {
  await db.transaction('rw', [db.exercises, db.plans], async () => {
    await db.exercises.update(id, { archived: true, archivedAt: Date.now() });
    for (const p of await plansUsing(db, id)) {
      await db.plans.update(p.id, { items: p.items.filter((i) => i.exerciseId !== id) });
    }
  });
}

export async function restoreExercise(db: GymDB, id: string): Promise<void> {
  await db.exercises.update(id, { archived: false, archivedAt: undefined });
}

export async function hasHistory(db: GymDB, exerciseId: string): Promise<boolean> {
  return (await db.sets.where('[exerciseId+endedAt]').between([exerciseId, -Infinity], [exerciseId, Infinity]).count()) > 0;
}

/** Is the exercise part of the unfinished workout? */
export async function inActiveWorkout(db: GymDB, exerciseId: string): Promise<boolean> {
  const active = await db.sessions.where('status').equals('active').toArray();
  return active.some((s) => s.exercises.some((e) => e.exerciseId === exerciseId));
}

/**
 * Deletes an exercise for good with everything about it: its sets (so also its records and charts)
 * and its place in plans and past workouts. The workouts themselves stay and still count.
 */
export async function deleteExercise(db: GymDB, id: string): Promise<void> {
  await db.transaction('rw', [db.exercises, db.plans, db.sessions, db.sets], async () => {
    if (await inActiveWorkout(db, id)) throw new Error('To ćwiczenie jest w trwającym treningu');
    for (const p of await plansUsing(db, id)) {
      await db.plans.update(p.id, { items: p.items.filter((i) => i.exerciseId !== id) });
    }
    const sets = db.sets.where('[exerciseId+endedAt]').between([id, -Infinity], [id, Infinity]);
    const withSets = new Set((await sets.toArray()).map((s) => s.sessionId));
    const sessions = (await db.sessions.toArray()).filter((s) => s.exercises.some((e) => e.exerciseId === id));
    for (const s of sessions) {
      await db.sessions.update(s.id, {
        exercises: s.exercises.filter((e) => e.exerciseId !== id),
        ...(withSets.has(s.id) ? { setsDeleted: true } : {}),
      });
    }
    await sets.delete();
    await db.exercises.delete(id);
  });
}

// --- Plans --------------------------------------------------------------------------------

/** The plans in use: without the archived ones. */
export async function activePlans(db: GymDB): Promise<Plan[]> {
  return (await db.plans.toArray()).filter((p) => !p.archived);
}

export function validatePlanName(name: string, plans: Pick<Plan, 'id' | 'name' | 'archived'>[], selfId?: string): string | null {
  const n = name.trim();
  if (!n) return 'Podaj nazwę planu';
  const same = plans.find((p) => p.id !== selfId && nameKey(p.name) === nameKey(n));
  if (same) return same.archived ? 'Plan o tej nazwie jest w Archiwum' : 'Plan o tej nazwie już istnieje';
  return null;
}

/** Items as they are saved: each exercise once, none that was deleted or archived meanwhile, values within their limits. */
async function cleanItems(db: GymDB, items: PlanItem[]): Promise<PlanItem[]> {
  const usable = usableItems(items, await db.exercises.toArray());
  return usable
    .filter((item, i) => usable.findIndex((other) => other.exerciseId === item.exerciseId) === i)
    .map((i) => newItem(i.exerciseId, i.sets, i.restSec));
}

/** The whole plan at once: with its days and exercises, or not at all. */
export async function createPlan(db: GymDB, name: string, weekdays: Weekday[] = [], items: PlanItem[] = []): Promise<Plan> {
  return db.transaction('rw', [db.plans, db.exercises], async () => {
    const err = validatePlanName(name, await db.plans.toArray());
    if (err) throw new Error(err);
    const plan: Plan = {
      id: newId(),
      name: name.trim(),
      weekdays: sortedDays(weekdays),
      items: await cleanItems(db, items),
      createdAt: Date.now(),
    };
    await db.plans.add(plan);
    return plan;
  });
}

/** Everything changed on the page of a plan, at once. The order cannot change while its workout is in progress (spec §7). */
export async function savePlan(db: GymDB, id: string, draft: PlanDraft): Promise<void> {
  await db.transaction('rw', [db.plans, db.exercises, db.sessions], async () => {
    const plan = await db.plans.get(id);
    if (!plan || plan.archived) throw new Error('Nie ma takiego planu');
    const err = validatePlanName(draft.name, await db.plans.toArray(), id);
    if (err) throw new Error(err);
    const items = await cleanItems(db, draft.items);
    const active = await db.sessions.where('status').equals('active').first();
    if (active?.planId === id && orderChanged(plan.items, items)) throw new Error('Kolejności nie można zmieniać podczas treningu');
    await db.plans.update(id, { name: draft.name.trim(), weekdays: sortedDays(draft.weekdays), items });
  });
}

export async function renamePlan(db: GymDB, id: string, name: string): Promise<void> {
  await db.transaction('rw', db.plans, async () => {
    const err = validatePlanName(name, await db.plans.toArray(), id);
    if (err) throw new Error(err);
    await db.plans.update(id, { name: name.trim() });
  });
}

/** Assigns days (or none). Plans with days join the queue in weekday order (spec §8). */
export async function setPlanWeekdays(db: GymDB, id: string, weekdays: Weekday[]): Promise<void> {
  await db.transaction('rw', db.plans, async () => {
    if (!(await db.plans.get(id))) throw new Error('Nie ma takiego planu');
    await db.plans.update(id, { weekdays: sortedDays(weekdays) });
  });
}

/** A plan also on this day; its other days stay. */
export async function addPlanToDay(db: GymDB, id: string, day: Weekday): Promise<void> {
  await db.transaction('rw', db.plans, async () => {
    const plan = await db.plans.get(id);
    if (!plan || plan.archived) throw new Error('Nie ma takiego planu');
    await db.plans.update(id, { weekdays: sortedDays([...plan.weekdays, day]) });
  });
}

/** Takes a plan off one day; without any day left it is outside the queue. */
export async function removePlanFromDay(db: GymDB, id: string, day: Weekday): Promise<void> {
  await db.transaction('rw', db.plans, async () => {
    const plan = await db.plans.get(id);
    if (!plan) throw new Error('Nie ma takiego planu');
    await db.plans.update(id, { weekdays: plan.weekdays.filter((d) => d !== day) });
  });
}

/** Deletes a plan. Past workouts keep their copy of the plan name and their sets. */
export async function deletePlan(db: GymDB, id: string): Promise<void> {
  await db.transaction('rw', [db.plans, db.sessions], async () => {
    const active = await db.sessions.where('status').equals('active').first();
    if (active?.planId === id) throw new Error('Ten plan jest w trakcie treningu');
    await db.plans.delete(id);
  });
}

/** Off every list and out of the queue, with its days and exercises kept. Refused while its workout is in progress. */
export async function archivePlan(db: GymDB, id: string): Promise<void> {
  await db.transaction('rw', [db.plans, db.sessions], async () => {
    const active = await db.sessions.where('status').equals('active').first();
    if (active?.planId === id) throw new Error('Ten plan jest w trakcie treningu');
    await db.plans.update(id, { archived: true, archivedAt: Date.now() });
  });
}

/** Back on its days. Its name is still its own: no other plan could take it. */
export async function restorePlan(db: GymDB, id: string): Promise<void> {
  await db.plans.update(id, { archived: undefined, archivedAt: undefined });
}

async function mutateItems(db: GymDB, planId: string, fn: (items: PlanItem[]) => PlanItem[]): Promise<void> {
  const plan = await db.plans.get(planId);
  if (!plan) throw new Error('Nie ma takiego planu');
  await db.plans.update(planId, { items: fn([...plan.items]) });
}

export async function addPlanItem(
  db: GymDB,
  planId: string,
  exerciseId: string,
  sets?: number,
  restSec?: number,
): Promise<void> {
  await db.transaction('rw', [db.plans, db.exercises], async () => {
    const ex = await db.exercises.get(exerciseId);
    if (!ex || ex.archived) throw new Error('Nie można dodać tego ćwiczenia');
    await mutateItems(db, planId, (items) => {
      if (items.some((i) => i.exerciseId === exerciseId)) throw new Error('To ćwiczenie już jest w planie');
      return [...items, newItem(exerciseId, sets, restSec)];
    });
  });
}

export async function removePlanItem(db: GymDB, planId: string, index: number): Promise<void> {
  await db.transaction('rw', db.plans, () => mutateItems(db, planId, (items) => items.filter((_, i) => i !== index)));
}

/**
 * Moves an exercise within a plan. Refused while this plan's workout is in progress
 * (spec §7: no reordering during an active workout).
 */
export async function movePlanItem(db: GymDB, planId: string, from: number, to: number): Promise<void> {
  await db.transaction('rw', [db.plans, db.sessions], async () => {
    const active = await db.sessions.where('status').equals('active').first();
    if (active?.planId === planId) throw new Error('Kolejności nie można zmieniać podczas treningu');
    await mutateItems(db, planId, (items) => {
      if (from < 0 || from >= items.length || to < 0 || to >= items.length) return items;
      const [moved] = items.splice(from, 1);
      items.splice(to, 0, moved!);
      return items;
    });
  });
}

export async function updatePlanItem(
  db: GymDB,
  planId: string,
  index: number,
  patch: Partial<Pick<PlanItem, 'sets' | 'restSec'>>,
): Promise<void> {
  await db.transaction('rw', db.plans, () =>
    mutateItems(db, planId, (items) =>
      items.map((it, i) =>
        i !== index
          ? it
          : newItem(it.exerciseId, patch.sets ?? it.sets, patch.restSec ?? it.restSec),
      ),
    ),
  );
}

// --- Activities ---------------------------------------------------------------------------

/** The regular activities in use, by their first day, then by name. */
export async function activeActivities(db: GymDB): Promise<Activity[]> {
  return (await db.activities.toArray())
    .filter((a) => !a.archived)
    .sort((a, b) => (a.weekdays[0] ?? 9) - (b.weekdays[0] ?? 9) || a.name.localeCompare(b.name));
}

export interface ActivityInput {
  name: string;
  weekdays: Weekday[];
  durationMin?: number;
}

export function validateActivity(input: ActivityInput, existing: Pick<Activity, 'id' | 'name' | 'archived'>[], selfId?: string): string | null {
  const n = input.name.trim();
  if (!n) return 'Podaj nazwę aktywności';
  if (existing.some((a) => a.id !== selfId && !a.archived && nameKey(a.name) === nameKey(n))) return 'Aktywność o tej nazwie już istnieje';
  if (input.weekdays.length === 0) return 'Wybierz co najmniej jeden dzień';
  if (input.durationMin !== undefined && (!Number.isInteger(input.durationMin) || input.durationMin < 1))
    return 'Czas: liczba minut ≥ 1';
  return null;
}

function cleanActivity(input: ActivityInput): Omit<Activity, 'id' | 'archived'> {
  const weekdays = sortedDays(input.weekdays);
  return {
    name: input.name.trim(),
    weekdays,
    ...(input.durationMin !== undefined ? { durationMin: input.durationMin } : {}),
  };
}

export async function createActivity(db: GymDB, input: ActivityInput): Promise<Activity> {
  return db.transaction('rw', db.activities, async () => {
    const err = validateActivity(input, await db.activities.toArray());
    if (err) throw new Error(err);
    const a: Activity = { id: newId(), ...cleanActivity(input), archived: false };
    await db.activities.add(a);
    return a;
  });
}

/**
 * A one-off activity (see Activity.onceOn), ticked off at once: today, or on the past day `date`.
 * Returns a Polish error, or null.
 */
export async function createOneOffActivity(
  db: GymDB,
  input: Omit<ActivityInput, 'weekdays'>,
  now: number,
  date = dateKey(new Date(now)),
): Promise<string | null> {
  checkPastDay(date, now);
  return db.transaction('rw', [db.activities, db.activityChecks], async () => {
    // Its name must differ from everything that can be on the list of that day. It needs no days.
    const existing = (await db.activities.toArray()).map((x) => (x.onceOn === date ? { ...x, archived: false } : x));
    const err = validateActivity({ ...input, weekdays: [0] }, existing);
    if (err) return err;
    const activity: Activity = { id: newId(), ...cleanActivity({ ...input, weekdays: [] }), onceOn: date, archived: true };
    await db.activities.add(activity);
    await db.activityChecks.add({ activityId: activity.id, date, checkedAt: now });
    return null;
  });
}

export async function updateActivity(db: GymDB, id: string, input: ActivityInput): Promise<void> {
  await db.transaction('rw', db.activities, async () => {
    const err = validateActivity(input, await db.activities.toArray(), id);
    if (err) throw new Error(err);
    const current = await db.activities.get(id);
    if (!current) throw new Error('Nie ma takiej aktywności');
    const { durationMin: _old, ...rest } = current;
    await db.activities.put({ ...rest, ...cleanActivity(input) });
  });
}

/** A regular activity also on this day; its other days stay. */
export async function addActivityToDay(db: GymDB, id: string, day: Weekday): Promise<void> {
  await db.transaction('rw', db.activities, async () => {
    const activity = await db.activities.get(id);
    if (!activity || activity.archived) throw new Error('Nie ma takiej aktywności');
    await db.activities.update(id, { weekdays: sortedDays([...activity.weekdays, day]) });
  });
}

/** Takes a regular activity off one day. From its only day: deleted, past check-offs are kept. */
export async function removeActivityFromDay(db: GymDB, id: string, day: Weekday): Promise<void> {
  await db.transaction('rw', db.activities, async () => {
    const activity = await db.activities.get(id);
    if (!activity) throw new Error('Nie ma takiej aktywności');
    const weekdays = activity.weekdays.filter((d) => d !== day);
    await db.activities.update(id, weekdays.length > 0 ? { weekdays } : { archived: true });
  });
}

/**
 * Removes an activity: a regular one from the schedule (past check-offs are kept), a one-off one
 * completely, with its check-off, as it is nowhere else than on the list of its day.
 */
export async function deleteActivity(db: GymDB, id: string): Promise<void> {
  await db.transaction('rw', [db.activities, db.activityChecks], async () => {
    const activity = await db.activities.get(id);
    if (!activity?.onceOn) {
      await db.activities.update(id, { archived: true, inArchive: undefined, archivedAt: undefined });
      return;
    }
    await db.activityChecks.delete([id, activity.onceOn]);
    await db.activities.delete(id);
  });
}

/** Only what already happened can be recorded: a day until today, written as in the database. */
export function checkPastDay(date: string, now: number): void {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  if (dateKey(new Date(y, m - 1, d)) !== date) throw new Error('Nieprawidłowa data');
  if (date > dateKey(new Date(now))) throw new Error('Ten dzień jeszcze nie nadszedł');
}

/** An activity in use was done on this day, whatever its weekdays; already ticked, it stays as it was. */
export async function addDoneActivity(db: GymDB, id: string, date: string, now: number): Promise<void> {
  checkPastDay(date, now);
  await db.transaction('rw', [db.activities, db.activityChecks], async () => {
    const activity = await db.activities.get(id);
    if (!activity || activity.archived) throw new Error('Nie ma takiej aktywności');
    if (await db.activityChecks.get([id, date])) return;
    await db.activityChecks.add({ activityId: id, date, checkedAt: now });
  });
}

/** It was not done on this day after all: other days and the plan of the week stay as they are. */
export async function removeDoneActivity(db: GymDB, id: string, date: string): Promise<void> {
  await db.transaction('rw', [db.activities, db.activityChecks], async () => {
    await db.activityChecks.delete([id, date]);
    // A one-off one is nowhere else than on the list of its day.
    if ((await db.activities.get(id))?.onceOn === date) await db.activities.delete(id);
  });
}

/** Archives a regular activity: on no day until it is restored. Its days and check-offs are kept. */
export async function archiveActivity(db: GymDB, id: string): Promise<void> {
  await db.activities.update(id, { archived: true, inArchive: true, archivedAt: Date.now() });
}

/** Back from the archive on its days, unless there is another one with this name by now. */
export async function restoreActivity(db: GymDB, id: string): Promise<void> {
  await db.transaction('rw', db.activities, async () => {
    const activity = await db.activities.get(id);
    if (!activity?.inArchive) throw new Error('Nie ma takiej aktywności');
    const err = validateActivity(activity, await db.activities.toArray(), id);
    if (err) throw new Error(err);
    await db.activities.update(id, { archived: false, inArchive: undefined, archivedAt: undefined });
  });
}
