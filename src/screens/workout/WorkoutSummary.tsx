import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../../db/db';
import { deleteWorkout, updateSet } from '../../db/workout';
import { formatDuration, plural } from '../../domain/numbers';
import { activeMs, pausedMs } from '../../domain/pauses';
import { recordSetIds } from '../../domain/records';
import { formatResult } from '../../format';
import { BackLink, ConfirmButton } from '../../ui';
import { SetEntry } from './SetEntry';


const DATE = new Intl.DateTimeFormat('pl-PL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/**
 * A finished workout: times, sets, records. Shown right after finishing and from the workout
 * history. Sets can be corrected, and the whole workout deleted (e.g. finished by mistake).
 */
export function WorkoutSummary({
  sessionId,
  onClose,
  fromHistory = false,
}: {
  sessionId: string;
  onClose: () => void;
  /** Opened from history (back link) rather than right after finishing ("Gotowe"). */
  fromHistory?: boolean;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const data = useLiveQuery(async () => {
    const session = await db.sessions.get(sessionId);
    if (!session) return null;
    const sets = await db.sets.where('sessionId').equals(sessionId).toArray();
    const exercises = new Map((await db.exercises.toArray()).map((e) => [e.id, e]));
    const records = new Set<string>();
    for (const se of session.exercises) {
      const ex = exercises.get(se.exerciseId);
      if (!ex) continue;
      const history = await db.sets
        .where('[exerciseId+endedAt]')
        .between([ex.id, -Infinity], [ex.id, Infinity])
        .toArray();
      for (const id of recordSetIds(ex.type, history)) records.add(id);
    }
    return { session, sets, exercises, records };
  }, [sessionId]);

  if (data === undefined) return null;
  if (data === null)
    return (
      <>
        {fromHistory && <BackLink onClick={onClose} label="Treningi" />}
        <p className="muted">Nie znaleziono treningu.</p>
      </>
    );
  const { session, sets, exercises, records } = data;
  // All durations without pauses.
  const secs = (a?: number, b?: number) =>
    a !== undefined && b !== undefined ? Math.round(activeMs(session.pauses, a, b) / 1000) : null;
  const paused = session.endedAt !== undefined ? Math.round(pausedMs(session.pauses, session.startedAt, session.endedAt) / 1000) : 0;
  const total = secs(session.startedAt, session.endedAt);
  const warmup = secs(session.warmupStartedAt, session.warmupEndedAt);
  const newRecords = sets.filter((s) => records.has(s.id)).length;

  return (
    <>
      {fromHistory && <BackLink onClick={onClose} label="Wróć" />}
      <div className="card">
        <h2>{fromHistory ? DATE.format(session.startedAt) : 'Trening zakończony'}</h2>
        <ul className="list">
          <li><span>Plan</span><strong>{session.planName}</strong></li>
          <li><span>Czas treningu</span><strong>{total !== null ? formatDuration(total) : '—'}</strong></li>
          <li><span>Rozgrzewka</span><strong>{warmup !== null ? formatDuration(warmup) : '—'}</strong></li>
          {paused > 0 && <li><span>Pauzy (poza czasem treningu)</span><strong>{formatDuration(paused)}</strong></li>}
          <li><span>Serie</span><strong>{sets.length}</strong></li>
          {newRecords > 0 && <li><span>Nowe rekordy</span><strong>{newRecords}</strong></li>}
        </ul>
        {session.endedEarly && <p className="muted small">Zakończony wcześniej — nie wszystkie serie z planu zostały wykonane.</p>}
      </div>

      {session.exercises.map((se) => {
        const ex = exercises.get(se.exerciseId);
        if (!ex) return null;
        const own = sets.filter((s) => s.exerciseId === se.exerciseId).sort((a, b) => a.idx - b.idx);
        const dur = secs(se.startedAt, se.endedAt);
        return (
          <div className="card" key={se.exerciseId}>
            <h2>
              {ex.name}{' '}
              <span className="muted small">
                {se.skipped ? 'pominięte' : dur !== null ? formatDuration(dur) : ''}
              </span>
            </h2>
            {own.length > 0 && (
              <ul className="list">
                {own.map((s, i) =>
                  editing === s.id ? (
                    <li key={s.id} style={{ display: 'block' }}>
                      <SetEntry
                        exercise={ex}
                        initial={{ load: s.load, value: s.value }}
                        submitLabel="Zapisz poprawkę"
                        onSubmit={async (r) => {
                          await updateSet(db, s.id, r);
                          setEditing(null);
                        }}
                        onCancel={() => setEditing(null)}
                      />
                    </li>
                  ) : (
                    <li key={s.id}>
                      <span>
                        {i + 1}. {formatResult(ex.type, s)}
                        {records.has(s.id) ? <span className="record" title="Rekord">rekord</span> : null}
                        <br />
                        <span className="muted small">
                          seria {formatDuration(secs(s.startedAt, s.endedAt)!)}
                          {s.restBeforeSec !== null ? ` · przerwa przed ${formatDuration(s.restBeforeSec)}` : ''}
                          {i >= se.plannedSets ? ' · dodatkowa' : ''}
                        </span>
                      </span>
                      <button className="link" onClick={() => setEditing(s.id)}>Popraw</button>
                    </li>
                  ),
                )}
              </ul>
            )}
          </div>
        );
      })}

      {!fromHistory && (
        <button className="btn" onClick={onClose}>
          Gotowe
        </button>
      )}
      <div className="card">
        <ConfirmButton
          label="Usuń trening"
          confirmLabel="Tak, usuń"
          question={
            <>
              Usunąć ten trening ({session.planName}, {sets.length} {plural(sets.length, 'seria', 'serie', 'serii')})? Kolejka planów,
              propozycje ciężaru i rekordy wrócą do stanu sprzed niego. Tego nie da się cofnąć.
            </>
          }
          onConfirm={async () => {
            await deleteWorkout(db, session.id);
            onClose();
          }}
        />
      </div>
    </>
  );
}
