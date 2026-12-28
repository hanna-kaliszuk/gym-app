import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import type { Activity, Exercise, Plan } from '../db/types';
import { normalize } from '../import/planMarkdown';
import type { Archived } from '../domain/planOrder';
import { planTime } from '../domain/planTime';
import { countedWorkouts } from '../domain/weekSummary';

export interface Archive {
  /** Each with the names of the exercises that are in it now. */
  plans: (Archived<Plan> & { exercises: string[] })[];
  exercises: Archived<Exercise>[];
  activities: Archived<Activity>[];
}

/** All that is in „Archiwum”, in no order: see sortArchived. `undefined` while loading. */
export function useArchive(): Archive | undefined {
  return useLiveQuery(async () => {
    const [plans, exercises, activities, sessions, sets, checks] = await Promise.all([
      db.plans.toArray(),
      db.exercises.toArray(),
      db.activities.toArray(),
      db.sessions.toArray(),
      db.sets.toArray(),
      db.activityChecks.toArray(),
    ]);
    const names = new Map(exercises.map((e) => [e.id, e.name]));
    const starts = new Map(sessions.filter((s) => s.status === 'done').map((s) => [s.id, s.startedAt]));
    const last = latest([
      ...countedWorkouts(sessions, sets).map((s): Done => [s.planId, s.startedAt]),
      ...sets.map((s): Done => [s.exerciseId, starts.get(s.sessionId)]),
      ...checks.map((c): Done => [c.activityId, noon(c.date)]),
    ]);
    return {
      plans: plans
        .filter((p) => p.archived)
        .map((plan) => {
          const time = planTime(plan.id, sessions);
          return {
            thing: plan,
            minutes: time.workouts > 0 ? time.minutes : null,
            lastAt: last(plan.id),
            exercises: plan.items.flatMap((i) => names.get(i.exerciseId) ?? []),
          };
        }),
      exercises: exercises.filter((e) => e.archived).map((thing) => ({ thing, minutes: null, lastAt: last(thing.id) })),
      activities: activities
        .filter((a) => a.inArchive)
        .map((thing) => ({ thing, minutes: thing.durationMin ?? null, lastAt: last(thing.id) })),
    };
  });
}

/** What was done (its id), and when. */
type Done = [id: string | null, at: number | undefined];

function latest(done: Done[]): (id: string) => number | null {
  const at = new Map<string, number>();
  for (const [id, t] of done) if (id !== null && t !== undefined && t > (at.get(id) ?? -Infinity)) at.set(id, t);
  return (id) => at.get(id) ?? null;
}

/** 'YYYY-MM-DD' → the middle of that day on this phone. */
const noon = (date: string): number => new Date(`${date}T12:00`).getTime();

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
