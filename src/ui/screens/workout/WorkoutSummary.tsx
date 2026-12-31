import { useState } from 'react';
import { correctSet, deleteWorkout, formatDuration, plural, useWorkoutSummary } from '../../../core';
import { formatResult } from '../../format';
import { BackLink, ConfirmButton } from '../../components';
import { SetEntry } from './SetEntry';

/**
 * A workout just finished: times, sets, records. Sets can be corrected, and the whole workout
 * deleted (e.g. finished by mistake). Later it opens as WorkoutHistory.
 */
export function WorkoutSummary({
  sessionId,
  onClose,
}: {
  sessionId: string;
  onClose: () => void;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const data = useWorkoutSummary(sessionId);

  if (data === undefined) return null;
  if (data === null) return <p className="muted">Nie znaleziono treningu.</p>;
  // All durations are without pauses.
  const { session, totalSec: total, warmupSec: warmup, pausedSec: paused, setCount, newRecordCount: newRecords } = data;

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
                    <br />
                    <span className="muted small">
                      {durationSec !== null && `seria ${formatDuration(durationSec)}`}
                      {s.restBeforeSec !== null ? ` · przerwa przed ${formatDuration(s.restBeforeSec)}` : ''}
                      {extra ? ' · dodatkowa' : ''}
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
      <div className="card">
        <ul className="list">
          <li><span>Plan</span><strong>{session.planName}</strong></li>
          <li><span>Czas treningu</span><strong>{total !== null ? formatDuration(total) : '—'}</strong></li>
          <li><span>Rozgrzewka</span><strong>{warmup !== null ? formatDuration(warmup) : '—'}</strong></li>
          {paused > 0 && <li><span>Pauzy (poza czasem treningu)</span><strong>{formatDuration(paused)}</strong></li>}
          <li><span>Serie</span><strong>{setCount}</strong></li>
          {newRecords > 0 && <li><span>Nowe rekordy</span><strong>{newRecords}</strong></li>}
        </ul>
        {session.endedEarly && <p className="muted small">Zakończony wcześniej — nie wszystkie serie z planu zostały wykonane.</p>}
      </div>

      <div className="card">
        <ConfirmButton
          label="Usuń trening"
          confirmLabel="Tak, usuń"
          question={
            <>
              Usunąć ten trening ({session.planName}, {setCount} {plural(setCount, 'seria', 'serie', 'serii')})? Kolejka planów,
              propozycje ciężaru i rekordy wrócą do stanu sprzed niego.
              <br />
              <strong>Tej operacji nie da się cofnąć!</strong>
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
