import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import type { Activity, Exercise, Plan } from '../db/types';
import { normalize } from '../import/planMarkdown';
import { planTime, type PlanTime } from '../domain/planTime';
import { countedWorkouts } from '../domain/weekSummary';

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'pl', { numeric: true });

export interface Archive {
  /** Each with the names of the exercises that are in it now. */
  plans: { plan: Plan; time: PlanTime; exercises: string[] }[];
  exercises: Exercise[];
  activities: Activity[];
}

/** All that is in „Archiwum”, by name. `undefined` while loading. */
export function useArchive(): Archive | undefined {
  return useLiveQuery(async () => {
    const [plans, exercises, activities, sessions] = await Promise.all([
      db.plans.toArray(),
      db.exercises.toArray(),
      db.activities.toArray(),
      db.sessions.toArray(),
    ]);
    const names = new Map(exercises.map((e) => [e.id, e.name]));
    return {
      plans: plans
        .filter((p) => p.archived)
        .sort(byName)
        .map((plan) => ({ plan, time: planTime(plan.id, sessions), exercises: plan.items.flatMap((i) => names.get(i.exerciseId) ?? []) })),
      exercises: exercises.filter((e) => e.archived).sort(byName),
      activities: activities.filter((a) => a.inArchive).sort(byName),
    };
  });
}

/** Workouts with this plan that count; `lastAt` = start of the newest one. */
export function usePlanWorkouts(planId: string): { count: number; lastAt: number | null } | undefined {
  return useLiveQuery(async () => {
    const own = await db.sessions.where('planId').equals(planId).toArray();
    const sets = await db.sets.where('sessionId').anyOf(own.map((s) => s.id)).toArray();
    const starts = countedWorkouts(own, sets).map((s) => s.startedAt);
    return { count: starts.length, lastAt: starts.length ? Math.max(...starts) : null };
  }, [planId]);
}

/** How many times the activity was ticked; `lastOn` = the last day ('YYYY-MM-DD'). */
export function useActivityDone(activityId: string): { count: number; lastOn: string | null } | undefined {
  return useLiveQuery(async () => {
    const days = (await db.activityChecks.filter((c) => c.activityId === activityId).toArray()).map((c) => c.date).sort();
    return { count: days.length, lastOn: days.at(-1) ?? null };
  }, [activityId]);
}

/** Where `query` is in `name`, by the same rules as matchesSearch: [start, end), or null. */
export function searchMatch(name: string, query: string): [number, number] | null {
  const q = normalize(query);
  if (!q) return null;
  for (let start = 0; start < name.length; start++) {
    if (/\s/.test(name[start]!) || !normalize(name.slice(start)).startsWith(q)) continue;
    for (let end = start + 1; end <= name.length; end++) if (normalize(name.slice(start, end)) === q) return [start, end];
  }
  return null;
}
