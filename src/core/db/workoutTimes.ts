import type { GymDB } from './db';
import { checkHour, pastStart } from './pastWorkout';
import { checkPastDay } from './plans';
import type { Session } from './types';
import { dateKey } from '../domain/dates';
import { activeMs } from '../domain/pauses';

/** When a finished workout was, and how long it took. */
export interface WorkoutTimes {
  /** 'YYYY-MM-DD' */
  date: string;
  /** 'HH:MM'; null = not remembered, only for a workout written down afterwards. */
  hour: string | null;
  /** Without pauses, as the app shows it. Undefined = stays as it is. */
  minutes?: number;
}

const hourOf = (time: number): string => {
  const d = new Date(time);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/**
 * Moves a finished workout to another day or hour, with everything in it, and changes its length:
 * only its end moves, so it cannot be shorter than to the end of the last set. Throws with a
 * Polish message; then nothing is changed.
 */
export async function changeTimes(db: GymDB, sessionId: string, { date, hour, minutes }: WorkoutTimes, now: number): Promise<void> {
  checkPastDay(date, now);
  checkHour(hour);
  await db.transaction('rw', [db.sessions, db.sets], async () => {
    const session = await db.sessions.get(sessionId);
    if (session?.status !== 'done') throw new Error('Nie ma takiego treningu');
    if (hour === null && !session.addedLater) throw new Error('Wpisz godzinę');

    const same = date === dateKey(new Date(session.startedAt)) && hour === (session.hourUnknown ? null : hourOf(session.startedAt));
    const others = (await db.sessions.toArray()).filter((s) => s.id !== sessionId);
    const by = same ? 0 : pastStart(date, hour, others, now) - session.startedAt;
    const sets = await db.sets.where('sessionId').equals(sessionId).toArray();
    const moved = moveSession(session, by);
    if (hour === null) moved.hourUnknown = true;
    else delete moved.hourUnknown;

    if (minutes !== undefined && moved.endedAt !== undefined) {
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > 24 * 60) throw new Error('Wpisz czas w minutach');
      const lastSet = Math.max(moved.startedAt, ...sets.filter((s) => !s.addedLater).map((s) => s.endedAt + by));
      const least = Math.max(1, Math.ceil(activeMs(moved.pauses, moved.startedAt, lastSet) / 60_000));
      if (minutes < least) throw new Error(`Ostatnia seria skończyła się po ${least} min, więc trening nie może być krótszy`);
      setLength(moved, minutes * 60_000);
    }
    if (moved.endedAt !== undefined && moved.endedAt > now) throw new Error('Trening nie może się kończyć w przyszłości');

    await db.sessions.put(moved);
    if (by !== 0) await db.sets.bulkPut(sets.map((s) => ({ ...s, startedAt: s.startedAt + by, endedAt: s.endedAt + by })));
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

/** The end after this much time outside pauses; pauses after it are gone. */
function setLength(session: Session, length: number): void {
  let end = session.startedAt + length;
  const kept = [];
  for (const p of [...(session.pauses ?? [])].sort((a, b) => a.from - b.from)) {
    if (p.from >= end) break;
    kept.push(p);
    end += (p.to ?? p.from) - p.from;
  }
  session.endedAt = end;
  if (session.pauses) session.pauses = kept;
  if (session.warmupEndedAt !== undefined) session.warmupEndedAt = Math.min(session.warmupEndedAt, end);
}
