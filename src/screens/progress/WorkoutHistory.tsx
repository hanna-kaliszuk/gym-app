import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { plural } from '../../domain/numbers';

const DATE = new Intl.DateTimeFormat('pl-PL', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

/** All finished workouts, newest first — also ones without any set (e.g. finished by mistake). */
export function WorkoutHistory({ onOpen }: { onOpen: (sessionId: string) => void }) {
  const data = useLiveQuery(async () => {
    const sessions = (await db.sessions.where('status').equals('done').toArray()).sort((a, b) => b.startedAt - a.startedAt);
    const counts = new Map<string, number>();
    for (const s of await db.sets.toArray()) counts.set(s.sessionId, (counts.get(s.sessionId) ?? 0) + 1);
    return sessions.map((s) => ({ session: s, sets: counts.get(s.id) ?? 0 }));
  });
  if (!data) return null;
  if (data.length === 0) return <p className="muted">Nie ma jeszcze zakończonych treningów.</p>;
  return (
    <div className="card">
      <ul className="list">
        {data.map(({ session: s, sets }) => (
          <li key={s.id}>
            <span>
              <strong>{s.planName}</strong> <span className="muted small">{DATE.format(s.startedAt)}</span>
              <br />
              <span className="muted small">
                {sets} {plural(sets, 'seria', 'serie', 'serii')}
                {s.endedEarly ? ' · zakończony wcześniej' : ''}
                {!s.inQueue ? ' · poza kolejką' : ''}
              </span>
            </span>
            <button className="link" onClick={() => onOpen(s.id)} aria-label={`Szczegóły treningu ${s.planName} z ${DATE.format(s.startedAt)}`}>
              Szczegóły
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
