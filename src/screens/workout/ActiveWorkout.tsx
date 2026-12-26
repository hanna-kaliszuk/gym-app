import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../../db/db';
import type { Exercise, Session } from '../../db/types';
import {
  addRest,
  discardWorkout,
  endSet,
  endWarmup,
  finishWorkout,
  pauseWorkout,
  resumeWorkout,
  saveSet,
  skipExercise,
  startSet,
  updateSet,
} from '../../db/workout';
import { formatDuration } from '../../domain/numbers';
import { isPaused } from '../../domain/pauses';
import { workoutView, type WorkoutView } from '../../domain/workoutView';
import { formatResult } from '../../format';
import { useNow, useWakeLock } from '../../hooks';
import { SetEntry } from './SetEntry';

export function ActiveWorkout({ session, onFinished }: { session: Session; onFinished: (id: string) => void }) {
  const now = useNow();
  // Paused: let the screen turn off as usual.
  useWakeLock(!isPaused(session));
  const data = useLiveQuery(async () => ({
    sets: await db.sets.where('sessionId').equals(session.id).toArray(),
    exercises: new Map((await db.exercises.toArray()).map((e) => [e.id, e])),
  }), [session.id]);
  const [editing, setEditing] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<'finish' | 'discard' | null>(null);

  if (!data) return null;
  const v = workoutView(session, data.sets, now);
  if (!v) return null;
  const ex = data.exercises.get(v.exercise.exerciseId);
  if (!ex) return <p className="error">Brak ćwiczenia w bazie.</p>;
  const next = v.nextExercise ? data.exercises.get(v.nextExercise.exerciseId) : undefined;
  // First time (no proposed load): once a set is saved, show the load actually used.
  const usedLoad = v.setsDone[v.setsDone.length - 1]?.load;
  const shownTarget = v.target.load === null && usedLoad != null ? { ...v.target, load: usedLoad } : v.target;
  const id = session.id;
  const t = () => Date.now();

  async function finish() {
    await finishWorkout(db, id, t());
    onFinished(id);
  }

  return (
    <div className="workout">
      <section className="card timer-card" aria-live="polite">
        <Timer v={v} />
        <p className="muted small">Trening {formatDuration(v.totalElapsedSec)} · plan {session.planName}</p>
        <h2 className="ex-name">{ex.name}</h2>
        <p>
          {v.phase === 'warmup' ? (
            'Rozgrzewka'
          ) : (
            <>
              <strong>
                {v.plannedDone && v.phase !== 'set' && v.phase !== 'entry'
                  ? `Serie ${v.setsDone.length}/${v.plannedSets} gotowe`
                  : session.live?.extra
                    ? `Seria dodatkowa (${v.setNumber})`
                    : `Seria ${v.setNumber} z ${v.plannedSets}`}
              </strong>
              {' · cel '}
              {formatResult(ex.type, shownTarget)}
              {ex.unilateral ? <span className="muted"> na stronę</span> : null}
            </>
          )}
        </p>
      </section>

      <section className="actions">
        {v.paused ? (
          <button className="btn big" onClick={() => resumeWorkout(db, id, t())}>
            Wznów trening
          </button>
        ) : (
          <>
            <Actions v={v} ex={ex} session={session} onFinish={finish} />
            <button className="btn secondary" onClick={() => pauseWorkout(db, id, t())}>
              Pauza
            </button>
          </>
        )}
      </section>

      {v.setsDone.length > 0 && (
        <section className="card">
          <h2>Zapisane serie</h2>
          <ul className="list">
            {v.setsDone.map((s, i) =>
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
                    {i >= v.plannedSets ? <span className="muted small"> · dodatkowa</span> : null}
                  </span>
                  <button className="link" onClick={() => setEditing(s.id)}>
                    Popraw
                  </button>
                </li>
              ),
            )}
          </ul>
        </section>
      )}

      <section className="card next-card">
        {next && v.nextExercise ? (
          <p>
            <span className="muted small">Następne</span>
            <br />
            <strong>{next.name}</strong> · {v.nextExercise.plannedSets} serie · cel{' '}
            {formatResult(next.type, v.nextExercise.target)}
          </p>
        ) : (
          <p className="muted">To ostatnie ćwiczenie.</p>
        )}
      </section>

      {confirm === null ? (
        <div className="row">
          <button className="btn secondary" onClick={() => setConfirm('finish')}>
            Zakończ trening
          </button>
          <button className="link danger" onClick={() => setConfirm('discard')}>
            Odrzuć trening
          </button>
        </div>
      ) : (
        <div className="card">
          {confirm === 'finish' ? (
            <>
              <p>
                <strong>Zakończyć trening?</strong>
                {v.phase === 'set' || v.phase === 'entry' ? (
                  <span className="muted"> Bieżąca, niezapisana seria nie zostanie zapisana.</span>
                ) : null}
              </p>
              <button className="btn" onClick={finish}>Tak, zakończ</button>
            </>
          ) : (
            <>
              <p>
                <strong>Odrzucić cały trening?</strong> <span className="muted">Zapisane serie zostaną usunięte.</span>
              </p>
              <button className="btn danger-btn" onClick={() => discardWorkout(db, id)}>Tak, odrzuć</button>
            </>
          )}
          <button className="btn secondary" onClick={() => setConfirm(null)}>Wróć</button>
        </div>
      )}
    </div>
  );
}

function Timer({ v }: { v: WorkoutView }) {
  if (v.paused) {
    // Frozen at the moment of pausing; the value shown is what continues after "Wznów".
    const shown =
      v.restLeftSec !== null
        ? v.restLeftSec < 0
          ? `+${formatDuration(-v.restLeftSec)}`
          : formatDuration(v.restLeftSec)
        : formatDuration(v.phaseElapsedSec);
    return (
      <div className="timer paused">
        <span className="timer-label">Pauza</span>
        <span className="timer-digits">{shown}</span>
      </div>
    );
  }
  if (v.restLeftSec !== null) {
    const over = v.restLeftSec < 0;
    return (
      <div className={`timer ${over ? 'over' : ''}`}>
        <span className="timer-label">{over ? 'Przerwa — ponad plan' : 'Przerwa'}</span>
        <span className="timer-digits">{over ? `+${formatDuration(-v.restLeftSec)}` : formatDuration(v.restLeftSec)}</span>
      </div>
    );
  }
  const label = { warmup: 'Rozgrzewka', ready: 'Przerwa', set: 'Seria', entry: 'Przerwa', rest: 'Przerwa' }[v.phase];
  return (
    <div className="timer">
      <span className="timer-label">{label}</span>
      <span className="timer-digits">{formatDuration(v.phaseElapsedSec)}</span>
    </div>
  );
}

function Actions({
  v,
  ex,
  session,
  onFinish,
}: {
  v: WorkoutView;
  ex: Exercise;
  session: Session;
  onFinish: () => void;
}) {
  const id = session.id;
  const t = () => Date.now();

  switch (v.phase) {
    case 'warmup':
      return (
        <button className="btn big" onClick={() => endWarmup(db, id, t())}>
          Koniec rozgrzewki
        </button>
      );

    case 'set':
      return (
        <button className="btn big" onClick={() => endSet(db, id, t())}>
          Koniec serii
        </button>
      );

    case 'entry': {
      // Pre-fill with the proposal; after a set at another load, keep that load (fewer taps).
      const lastLoad = v.setsDone[v.setsDone.length - 1]?.load;
      return (
        <>
          <div className="card">
            <SetEntry
              key={`${v.exIdx}-${v.setNumber}`}
              exercise={ex}
              initial={{ load: lastLoad !== undefined ? lastLoad : v.target.load, value: v.target.value }}
              submitLabel="Zapisz serię"
              onSubmit={(r) => saveSet(db, id, r)}
            />
          </div>
          {v.restLeftSec !== null && (
            <button className="btn secondary" onClick={() => addRest(db, id)}>
              +10 s przerwy
            </button>
          )}
        </>
      );
    }

    case 'ready':
    case 'rest': {
      const counting = v.restLeftSec !== null && v.restLeftSec > 0;
      const movesOn = v.nextSetExIdx !== null && v.nextSetExIdx !== v.exIdx;
      const nextName = movesOn ? session.exercises[v.nextSetExIdx!] : null;
      return (
        <>
          {v.nextSetExIdx === null ? (
            <button className="btn big" onClick={onFinish}>
              Zakończ trening
            </button>
          ) : (
            <button className="btn big" onClick={() => startSet(db, id, t())}>
              {counting ? 'Pomiń przerwę — start serii' : 'Start serii'}
              {nextName ? <span className="btn-sub">następne ćwiczenie</span> : null}
            </button>
          )}
          <div className="row">
            {v.restLeftSec !== null && (
              <button className="btn secondary" onClick={() => addRest(db, id)}>
                +10 s
              </button>
            )}
            {v.plannedDone && (
              <button className="btn secondary" onClick={() => startSet(db, id, t(), { extra: true })}>
                Seria dodatkowa
              </button>
            )}
            {!v.plannedDone && !v.isLastExercise && (
              <button className="btn secondary" onClick={() => skipExercise(db, id)}>
                Pomiń ćwiczenie
              </button>
            )}
          </div>
        </>
      );
    }
  }
}
