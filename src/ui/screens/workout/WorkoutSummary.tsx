import { useState } from 'react';
import { correctSet, deleteWorkout, formatDuration, plural, useWorkoutSummary } from '../../../core';
import { formatResult } from '../../format';
import { BackLink, ConfirmButton } from '../../components';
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
  // Right after finishing the sets are one tap away; from history they are on the same page.
  const [reviewing, setReviewing] = useState(false);
  const data = useWorkoutSummary(sessionId);

  if (data === undefined) return null;
  if (data === null)
    return (
      <>
        {fromHistory && <BackLink onClick={onClose} label="Treningi" />}
        <p className="muted">Nie znaleziono treningu.</p>
      </>
    );
  // All durations are without pauses.
  const { session, timesKnown, totalSec: total, warmupSec: warmup, pausedSec: paused, setCount, newRecordCount: newRecords } = data;

  const sets = data.exercises.map(({ exercise: ex, skipped, durationSec: dur, sets: own }) => {
    return (
      <div className="card" key={ex.id}>
        <h2>
          {ex.name}{' '}
          <span className="muted small">
            {skipped ? 'pominięte' : dur !== null ? formatDuration(dur) : ''}
          </span>
        </h2>
        {own.length > 0 && (
          <ul className="list">
            {own.map(({ set: s, isRecord, durationSec, extra }, i) =>
              editing === s.id ? (
                <li key={s.id} style={{ display: 'block' }}>
                  <SetEntry
                    exercise={ex}
                    initial={{ load: s.load, value: s.value }}
                    submitLabel="Zapisz poprawkę"
                    onSubmit={async (r) => {
                      await correctSet(s.id, r);
                      setEditing(null);
                    }}
                    onCancel={() => setEditing(null)}
                  />
                </li>
              ) : (
                <li key={s.id}>
                  <span>
                    {i + 1}. {s.side ? `${s.side} · ` : ''}{formatResult(ex.type, s)}
                    {isRecord ? <span className="record" title="Rekord">rekord</span> : null}
                    {timesKnown ? (
                      <>
                        <br />
                        <span className="muted small">
                          seria {formatDuration(durationSec)}
                          {s.restBeforeSec !== null ? ` · przerwa przed ${formatDuration(s.restBeforeSec)}` : ''}
                          {extra ? ' · dodatkowa' : ''}
                        </span>
                      </>
                    ) : (
                      extra && <span className="muted small"> · dodatkowa</span>
                    )}
                  </span>
                  <button className="link" onClick={() => setEditing(s.id)}>Popraw</button>
                </li>
              ),
            )}
          </ul>
        )}
      </div>
    );
  });

  const show = (review: boolean) => {
    setReviewing(review);
    setEditing(null);
    window.scrollTo(0, 0);
  };

  if (reviewing)
    return (
      <>
        <BackLink onClick={() => show(false)} label="Podsumowanie" />
        {sets}
      </>
    );

  return (
    <>
      {fromHistory ? (
        <BackLink onClick={onClose} label="Wróć" />
      ) : (
        <div className="finished">
          <h2>Trening zakończony</h2>
          <button className="btn" onClick={onClose}>
            Gotowe
          </button>
          {setCount > 0 && (
            <button className="btn secondary" onClick={() => show(true)}>
              Przejrzyj serie
            </button>
          )}
        </div>
      )}
      <div className="card">
        {fromHistory && <h2>{DATE.format(session.startedAt)}</h2>}
        <ul className="list">
          <li><span>Plan</span><strong>{session.planName}</strong></li>
          {timesKnown && <li><span>Czas treningu</span><strong>{total !== null ? formatDuration(total) : '—'}</strong></li>}
          {timesKnown && <li><span>Rozgrzewka</span><strong>{warmup !== null ? formatDuration(warmup) : '—'}</strong></li>}
          {paused > 0 && <li><span>Pauzy (poza czasem treningu)</span><strong>{formatDuration(paused)}</strong></li>}
          <li><span>Serie</span><strong>{setCount}</strong></li>
          {newRecords > 0 && <li><span>Nowe rekordy</span><strong>{newRecords}</strong></li>}
        </ul>
        {!timesKnown && <p className="muted small">Dodany później, więc bez czasów.</p>}
        {session.endedEarly && <p className="muted small">Zakończony wcześniej — nie wszystkie serie z planu zostały wykonane.</p>}
      </div>

      {fromHistory && sets}

      <div className="card">
        <ConfirmButton
          label="Usuń trening"
          confirmLabel="Tak, usuń"
          question={
            <>
              Usunąć ten trening ({session.planName}, {setCount} {plural(setCount, 'seria', 'serie', 'serii')})? Kolejka planów,
              propozycje ciężaru i rekordy wrócą do stanu sprzed niego. Tego nie da się cofnąć.
            </>
          }
          onConfirm={async () => {
            await deleteWorkout(session.id);
            onClose();
          }}
        />
      </div>
    </>
  );
}
