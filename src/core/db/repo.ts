import { UserError } from '../domain/errors';
import { activePlans } from './plans';
import type { GymDB } from './db';
import { activeMs, type Pause } from '../domain/pauses';
import { newId } from './db';
import type { Exercise, Plan, Session, SessionExercise, SetLog, Side } from './types';
import { nextTarget, type LastPerformance, type ProposedTarget } from '../domain/progression';
import { nextInQueue } from '../domain/queue';
import { savedQueueReset } from './queueReset';
import { T } from '../texts';

/**
 * The most recent finished workout that has logged sets for this exercise — from any plan,
 * so history is shared between plans (spec §5).
 */
export async function lastPerformance(db: GymDB, exerciseId: string): Promise<LastPerformance | null> {
  const setsNewestFirst = await db.sets
    .where('[exerciseId+endedAt]')
    .between([exerciseId, -Infinity], [exerciseId, Infinity])
    .reverse()
    .toArray();
  const checked = new Set<string>();
  for (const s of setsNewestFirst) {
    if (checked.has(s.sessionId)) continue;
    checked.add(s.sessionId);
    const session = await db.sessions.get(s.sessionId);
    if (!session || session.status !== 'done') continue;
    const se = session.exercises.find((e) => e.exerciseId === exerciseId);
    if (!se) continue;
    return { sessionExercise: se, sets: setsNewestFirst.filter((x) => x.sessionId === s.sessionId) };
  }
  return null;
}

/** `plannedSets`: how many sets the plan has now; default = as many as last time. */
export async function proposeTarget(db: GymDB, exercise: Exercise, plannedSets?: number): Promise<ProposedTarget> {
  return nextTarget(exercise, await lastPerformance(db, exercise.id), plannedSets);
}

export async function getActiveSession(db: GymDB): Promise<Session | undefined> {
  return db.sessions.where('status').equals('active').first();
}

/** Starts a workout from a plan: targets are fixed now (spec §6), queue status decided now (§8). */
export async function startSession(db: GymDB, plan: Plan, now = Date.now()): Promise<Session> {
  return db.transaction('rw', [db.sessions, db.sets, db.plans, db.exercises, db.settings], async () => {
    if (await getActiveSession(db)) throw new UserError(T.workout.alreadyActive);
    const [plans, sessions] = await Promise.all([activePlans(db), db.sessions.toArray()]);
    const next = nextInQueue(plans, sessions, await savedQueueReset(db));
    const inQueue = next?.plan.id === plan.id;

    const exercises: SessionExercise[] = [];
    for (const item of plan.items) {
      const ex = await db.exercises.get(item.exerciseId);
      if (!ex) continue;
      const t = await proposeTarget(db, ex, item.sets);
      exercises.push({
        exerciseId: ex.id,
        plannedSets: item.sets,
        restSec: item.restSec,
        target: { load: t.load, value: t.value },
        setValues: t.setValues,
        firstTime: t.firstTime,
      });
    }

    const session: Session = {
      id: newId(),
      planId: plan.id,
      planName: plan.name,
      inQueue,
      queueWeekday: inQueue ? next.weekday : null,
      status: 'active',
      startedAt: now,
      warmupStartedAt: now,
      exercises,
      live: { exIdx: 0, phase: 'warmup', since: now },
    };
    await db.sessions.add(session);
    return session;
  });
}

export interface LogSetInput {
  sessionId: string;
  exerciseId: string;
  startedAt: number;
  endedAt: number;
  load: number | null;
  value: number;
  side?: Side;
}

/** `pauses` of the workout are left out of the recorded rest. */
export async function logSet(db: GymDB, input: LogSetInput, pauses: Pause[] = []): Promise<SetLog> {
  return db.transaction('rw', db.sets, async () => {
    const inSession = await db.sets.where('sessionId').equals(input.sessionId).toArray();
    const sameExercise = inSession.filter((s) => s.exerciseId === input.exerciseId);
    // Rest = end of the previous set in this workout (any exercise) → start of this one.
    const prevAny = inSession.sort((a, b) => b.endedAt - a.endedAt)[0];
    const set: SetLog = {
      id: newId(),
      ...input,
      idx: sameExercise.length ? Math.max(...sameExercise.map((s) => s.idx)) + 1 : 0,
      restBeforeSec: prevAny ? Math.round(activeMs(pauses, prevAny.endedAt, input.startedAt) / 1000) : null,
    };
    await db.sets.add(set);
    return set;
  });
}
