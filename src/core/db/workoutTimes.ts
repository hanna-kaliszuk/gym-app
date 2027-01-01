import { UserError } from '../domain/errors';
import type { GymDB } from './db';
import { checkPastDay } from './plans';
import type { Session } from './types';
import { T } from '../texts';

/** The day of a finished workout, and how long it took. */
export interface WorkoutTimes {
  /** 'YYYY-MM-DD' */
  date: string;
  /** Without pauses, as the app shows it. Undefined = stays as it is; null = not known, only for a workout written down afterwards. */
  minutes?: number | null;
}

export function checkMinutes(minutes: number): void {
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 24 * 60) throw new UserError(T.errors.minutes);
}

/**
 * Moves a finished workout to another day, with everything in it, and changes its length. The times
 * of its sets and exercises stay as they were measured. The hour is shown nowhere: it only gives the
 * order, so it moves when the workout would not be over yet. Throws with a Polish message; then
 * nothing is changed.
 */
export async function changeTimes(db: GymDB, sessionId: string, { date, minutes }: WorkoutTimes, now: number): Promise<void> {
  checkPastDay(date, now);
  if (minutes) checkMinutes(minutes);
  await db.transaction('rw', [db.sessions, db.sets], async () => {
    const session = await db.sessions.get(sessionId);
    if (session?.status !== 'done') throw new UserError(T.workout.missing);
    const changed = { ...session };
    if (minutes) changed.endedAt = endAfter(session, minutes * 60_000);
    else if (minutes !== undefined) {
      if (minutes !== null || !session.addedLater) throw new UserError(T.errors.minutes);
      delete changed.endedAt;
    }

    const [y, m, d] = date.split('-').map(Number) as [number, number, number];
    const length = (changed.endedAt ?? changed.startedAt) - changed.startedAt;
    let startedAt = new Date(session.startedAt).setFullYear(y, m - 1, d);
    if (startedAt + length > now) startedAt = Math.max(new Date(y, m - 1, d).getTime(), now - length);
    const by = startedAt - session.startedAt;
    await db.sessions.put(moveSession(changed, by));
    if (by === 0) return;
    const sets = await db.sets.where('sessionId').equals(sessionId).toArray();
    await db.sets.bulkPut(sets.map((s) => ({ ...s, startedAt: s.startedAt + by, endedAt: s.endedAt + by })));
  });
}

function moveSession(session: Session, by: number): Session {
  const at = <K extends string>(key: K, time: number | undefined) => (time === undefined ? {} : { [key]: time + by });
  return {
    ...session,
    startedAt: session.startedAt + by,
    ...at('endedAt', session.endedAt),
    ...at('warmupStartedAt', session.warmupStartedAt),
    ...at('warmupEndedAt', session.warmupEndedAt),
    exercises: session.exercises.map((e) => ({ ...e, ...at('startedAt', e.startedAt), ...at('endedAt', e.endedAt) })),
    ...(session.pauses ? { pauses: session.pauses.map((p) => ({ from: p.from + by, ...at('to', p.to) })) } : {}),
  };
}

/** The end of a workout with this much time outside its pauses. */
function endAfter({ startedAt, pauses = [] }: Session, length: number): number {
  let end = startedAt + length;
  for (const p of [...pauses].sort((a, b) => a.from - b.from)) if (p.from < end) end += (p.to ?? p.from) - p.from;
  return end;
}
