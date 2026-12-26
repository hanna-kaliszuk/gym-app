import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  addRest,
  correctSet,
  discardWorkout,
  endSet,
  endWarmup,
  finishWorkout,
  formatDuration,
  isPaused,
  parseNumber,
  pauseWorkout,
  resumeWorkout,
  saveSet,
  skipExercise,
  startSet,
  useExerciseProgress,
  useWorkoutScreen,
  type Exercise,
  type Session,
  type SetLog,
  type WorkoutView,
} from '../../../core';
import { formatResult } from '../../format';
import { useKeyboardHeight, useNow, useWakeLock } from '../../hooks';
import { LoadStepper, loadLabel, loadText, SetEntry, type SetEntryHandle } from './SetEntry';

/**
 * The workout in progress. What happens now is at the top; the main button is always in the same
 * place at the bottom, so it can be found without looking. Rare actions are under "Więcej".
 */
export function ActiveWorkout({ session, onFinished }: { session: Session; onFinished: (id: string) => void }) {
  const now = useNow();
  // Paused: let the screen turn off as usual.
  useWakeLock(!isPaused(session));
  const keyboard = useKeyboardHeight();
  const screen = useWorkoutScreen(session, now);
  const entry = useRef<SetEntryHandle>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  // Load chosen during the rest for the coming set. Not saved until the set is.
  const [chosen, setChosen] = useState<{ exIdx: number; load: string } | null>(null);

  if (!screen) return null;
  const { view: v, exercise: ex, nextExercise: next } = screen;
  if (!ex) return <p className="error">Brak ćwiczenia w bazie.</p>;
  const id = session.id;
  const resting = v.phase === 'ready' || v.phase === 'rest';
  const edited = v.setsDone.find((s) => s.id === editing);

  async function finish() {
    await finishWorkout(id);
    onFinished(id);
  }

  // The exercise and proposed load of the set that "Start serii" begins.
  const coming = screen.startsNextExercise ? next : ex;
  const comingLoad = screen.startsNextExercise ? (v.nextExercise?.target.load ?? null) : screen.entryInitial.load;
  const chosenFor = (exIdx: number) => (chosen?.exIdx === exIdx ? chosen.load : null);
  const entryChosen = chosenFor(v.exIdx);

  const main = ((): { label: ReactNode; run: () => unknown } => {
    if (v.paused) return { label: 'Wznów trening', run: () => resumeWorkout(id) };
    if (v.phase === 'warmup') return { label: 'Koniec rozgrzewki', run: () => endWarmup(id) };
    if (v.phase === 'set') return { label: 'Koniec serii', run: () => endSet(id) };
    if (v.phase === 'entry') return { label: 'Zapisz serię', run: () => entry.current?.submit() };
    if (v.nextSetExIdx === null) return { label: 'Zakończ trening', run: finish };
    return {
      label: (
        <>
          {v.restLeftSec !== null && v.restLeftSec > 0 ? 'Pomiń przerwę — start serii' : 'Start serii'}
          {screen.startsNextExercise ? <span className="btn-sub">następne ćwiczenie</span> : null}
        </>
      ),
      run: () => startSet(id),
    };
  })();

  return (
    <div className="workout">
      <section className="card timer-card">
        <Timer v={v} />
        <p className="muted small">
          Trening {formatDuration(v.totalElapsedSec)} · {session.planName} · ćwiczenie {v.exIdx + 1} z {session.exercises.length}
        </p>
        <div aria-live="polite">
          <h2 className="ex-name">{ex.name}</h2>
          <p className="set-line">
            {v.phase === 'warmup' ? null : (
              <>
                <strong>
                  {v.plannedDone && resting
                    ? `Serie ${v.setsDone.length}/${v.plannedSets} gotowe`
                    : session.live?.extra
                      ? `Seria dodatkowa (${v.setNumber})`
                      : `Seria ${v.setNumber} z ${v.plannedSets}`}
                </strong>
                {' · '}
              </>
            )}
            cel {formatResult(ex.type, screen.shownTarget)}
            {ex.unilateral ? <span className="muted"> na stronę</span> : null}
          </p>
        </div>
      </section>

      {v.phase === 'entry' && (
        <section className="card">
          <SetEntry
            key={`${v.exIdx}-${v.setNumber}`}
            ref={entry}
            exercise={ex}
            initial={{ ...screen.entryInitial, load: entryChosen === null ? screen.entryInitial.load : parseNumber(entryChosen) }}
            onSubmit={async (r) => {
              if (v.paused) return;
              await saveSet(id, r);
              setChosen(null);
            }}
          />
        </section>
      )}

      {resting && !v.paused && v.nextSetExIdx !== null && coming && (
        <section className="card entry">
          <LoadStepper
            exercise={coming}
            label={screen.startsNextExercise ? `${coming.name}: ${loadLabel(coming).toLowerCase()}` : `Następna seria: ${loadLabel(coming).toLowerCase()}`}
            value={chosenFor(v.nextSetExIdx) ?? loadText(comingLoad)}
            onChange={(load) => setChosen({ exIdx: v.nextSetExIdx!, load })}
          />
        </section>
      )}

      {edited ? (
        <section className="card">
          <h2>Popraw serię {v.setsDone.indexOf(edited) + 1}</h2>
          <SetEntry
            key={edited.id}
            exercise={ex}
            initial={{ load: edited.load, value: edited.value }}
            submitLabel="Zapisz poprawkę"
            onSubmit={async (r) => {
              await correctSet(edited.id, r);
              setEditing(null);
            }}
            onCancel={() => setEditing(null)}
          />
        </section>
      ) : (
        <SetTable exercise={ex} planned={v.plannedSets} done={v.setsDone} onEdit={setEditing} />
      )}

      <section className="dock" style={keyboard > 0 ? { bottom: keyboard } : undefined}>
        <p className="next-line small">
          {next && v.nextExercise ? (
            <>
              <span className="muted">Następne:</span> <strong>{next.name}</strong> · {formatResult(next.type, v.nextExercise.target)}
            </>
          ) : (
            <span className="muted">To ostatnie ćwiczenie.</span>
          )}
        </p>
        <div className="row">
          {v.restLeftSec !== null && !v.paused && (
            <button className="btn secondary" onClick={() => addRest(id)}>
              +10 s
            </button>
          )}
          {v.plannedDone && resting && !v.paused && (
            <button className="btn secondary" onClick={() => startSet(id, { extra: true })}>
              Seria dodatkowa
            </button>
          )}
          <button className="btn secondary" onClick={() => setMore(true)}>
            Więcej
          </button>
        </div>
        <MainButton key={`${v.exIdx}-${v.setNumber}-${v.phase}-${v.paused}`} onPress={main.run}>
          {main.label}
        </MainButton>
      </section>

      {more && (
        <MoreSheet
          unsaved={v.phase === 'set' || v.phase === 'entry'}
          onClose={() => setMore(false)}
          onPause={v.paused ? undefined : () => pauseWorkout(id)}
          onSkip={resting && !v.paused && !v.plannedDone && !v.isLastExercise ? () => skipExercise(id) : undefined}
          onFinish={finish}
          onDiscard={() => discardWorkout(id)}
        />
      )}
    </div>
  );
}

/**
 * The one main button. It changes meaning in place, so for a moment after each change (it is
 * remounted by its key) it ignores taps: a double tap must not also do the next step.
 */
function MainButton({ onPress, children }: { onPress: () => unknown; children: ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setReady(true), 500);
    return () => window.clearTimeout(id);
  }, []);
  return (
    <button className="btn big" disabled={!ready} onClick={onPress}>
      {children}
    </button>
  );
}

/** Sets of this exercise next to the ones from the last workout. Tap a saved one to correct it. */
function SetTable({
  exercise,
  planned,
  done,
  onEdit,
}: {
  exercise: Exercise;
  planned: number;
  done: SetLog[];
  onEdit: (setId: string) => void;
}) {
  const last = useExerciseProgress(exercise.id)?.history[0]?.sets ?? [];
  return (
    <section className="card">
      <table className="set-table">
        <thead>
          <tr>
            <th scope="col">Seria</th>
            <th scope="col">Ostatnio</th>
            <th scope="col">Dziś</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: Math.max(planned, done.length) }, (_, i) => {
            const before = last[i];
            const today = done[i];
            return (
              <tr key={i}>
                <th scope="row">
                  {i + 1}
                  {i >= planned ? <span className="muted small"> dod.</span> : null}
                </th>
                <td className="muted">{before ? formatResult(exercise.type, before.set) : '–'}</td>
                <td>
                  {today ? (
                    <button className="link" aria-label={`Popraw serię ${i + 1}: ${formatResult(exercise.type, today)}`} onClick={() => onEdit(today.id)}>
                      {formatResult(exercise.type, today)}
                    </button>
                  ) : (
                    <span className="muted">–</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

/** Rare actions, in a sheet from the bottom. Ending the workout either way is confirmed here. */
function MoreSheet({
  unsaved,
  onClose,
  onPause,
  onSkip,
  onFinish,
  onDiscard,
}: {
  unsaved: boolean;
  onClose: () => void;
  onPause?: () => unknown;
  onSkip?: () => unknown;
  onFinish: () => unknown;
  onDiscard: () => unknown;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [confirm, setConfirm] = useState<'finish' | 'discard' | null>(null);
  useEffect(() => {
    const d = dialog.current;
    d?.showModal();
    d?.focus(); // the sheet itself, not its first button
    return () => d?.close();
  }, []);
  const pick = (action: () => unknown) => () => {
    void action();
    onClose();
  };

  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-label="Więcej"
      tabIndex={-1}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // A tap outside the content lands on the dialog itself.
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="sheet-body">
        {confirm === null ? (
          <>
            {onPause && <button className="btn secondary" onClick={pick(onPause)}>Pauza</button>}
            {onSkip && <button className="btn secondary" onClick={pick(onSkip)}>Pomiń ćwiczenie</button>}
            <button className="btn secondary" onClick={() => setConfirm('finish')}>Zakończ trening</button>
            <button className="btn secondary danger-text" onClick={() => setConfirm('discard')}>Odrzuć trening</button>
            <button className="btn quiet" onClick={onClose}>Zamknij</button>
          </>
        ) : (
          <>
            {confirm === 'finish' ? (
              <>
                <p>
                  <strong>Zakończyć trening?</strong>
                  {unsaved ? <span className="muted"> Bieżąca, niezapisana seria nie zostanie zapisana.</span> : null}
                </p>
                <button className="btn" onClick={pick(onFinish)}>Tak, zakończ</button>
              </>
            ) : (
              <>
                <p>
                  <strong>Odrzucić cały trening?</strong> <span className="muted">Zapisane serie zostaną usunięte.</span>
                </p>
                <button className="btn danger-btn" onClick={pick(onDiscard)}>Tak, odrzuć</button>
              </>
            )}
            <button className="btn secondary" onClick={() => setConfirm(null)}>Wróć</button>
          </>
        )}
      </div>
    </dialog>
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
