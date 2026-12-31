import type { Exercise, Plan, PlanItem, Weekday } from '../db/types';

/** What a plan has: typed in or changed on the screen, and nothing of it is saved until the user says so. */
export interface PlanDraft {
  name: string;
  weekdays: Weekday[];
  items: PlanItem[];
}

export const DEFAULT_SETS = 3;
export const DEFAULT_REST_SEC = 90;

/** What an exercise in a plan can have; `step` = how much one tap changes it. */
export const SETS_LIMITS = { min: 1, max: 20, step: 1 } as const;
export const REST_LIMITS = { min: 0, max: 900, step: 15 } as const;

const within = ({ min, max }: { min: number; max: number }, n: number) => Math.min(max, Math.max(min, Math.round(n)));

export const newItem = (exerciseId: string, sets = DEFAULT_SETS, restSec = DEFAULT_REST_SEC): PlanItem => ({
  exerciseId,
  sets: within(SETS_LIMITS, sets),
  restSec: within(REST_LIMITS, restSec),
});

/** Each day once, Monday first. */
export const sortedDays = (days: Weekday[]): Weekday[] => [...new Set(days)].sort((a, b) => a - b);

export const draftOf = ({ name, weekdays, items }: Plan): PlanDraft => ({ name, weekdays, items });

/** Added at the end; one that is already there stays as it is. */
export function withExercise(items: PlanItem[], exerciseId: string): PlanItem[] {
  return items.some((i) => i.exerciseId === exerciseId) ? items : [...items, newItem(exerciseId)];
}

export const withoutExercise = (items: PlanItem[], exerciseId: string): PlanItem[] => items.filter((i) => i.exerciseId !== exerciseId);

export const withChange = (items: PlanItem[], exerciseId: string, change: Partial<Pick<PlanItem, 'sets' | 'restSec'>>): PlanItem[] =>
  items.map((i) => (i.exerciseId === exerciseId ? newItem(exerciseId, change.sets ?? i.sets, change.restSec ?? i.restSec) : i));

/** Out of range: no change. */
export function withMoved(items: PlanItem[], from: number, to: number): PlanItem[] {
  if (from < 0 || from >= items.length || to < 0 || to >= items.length) return items;
  const next = [...items];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** An exercise deleted or archived meanwhile is no longer a part of any plan. */
export function usableItems(items: PlanItem[], exercises: Exercise[]): PlanItem[] {
  const usable = new Set(exercises.filter((e) => !e.archived).map((e) => e.id));
  return items.filter((i) => usable.has(i.exerciseId));
}

/** Would saving `draft` change anything? */
export function draftChanged(draft: PlanDraft, saved: PlanDraft): boolean {
  const key = (d: PlanDraft) =>
    JSON.stringify([d.name.trim(), sortedDays(d.weekdays), d.items.map((i) => [i.exerciseId, i.sets, i.restSec])]);
  return key(draft) !== key(saved);
}

/** Do the exercises that are in both lists come in another order? */
export function orderChanged(before: PlanItem[], after: PlanItem[]): boolean {
  const ids = (list: PlanItem[], other: PlanItem[]) => list.map((i) => i.exerciseId).filter((id) => other.some((o) => o.exerciseId === id));
  return ids(before, after).join() !== ids(after, before).join();
}
