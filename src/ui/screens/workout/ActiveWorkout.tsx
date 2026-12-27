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
  sideOfSet,
  skipExercise,
  startSet,
  useExerciseProgress,
  useWorkoutScreen,
  type Exercise,
  type Session,
  type SetLog,
  type WorkoutView,
} from '../../../core';
import { Dialog } from '../../components';
import { formatResult, formatTarget } from '../../format';
import { useKeyboardHeight, useNow, useWakeLock } from '../../hooks';
import { LoadStepper, loadLabel, loadText, SetEntry, type SetEntryHandle } from './SetEntry';

/**
 * The workout in progress. What happens now is at the top; the main button is always in the same
 * place at the bottom, so it can be found without looking. Rare actions are under "Więcej".
 */
export function ActiveWorkout({
  session,
  onFinished,
  onOpenSettings,
}: {
  session: Session;
  onFinished: (id: string) => void;
  onOpenSettings: () => void;
}) {
  // The clock ticks a few times a second, so its last tick may be older than a pause just started;
  // without this the frozen time could still jump by a second.
  const now = Math.max(useNow(), session.pauses?.at(-1)?.from ?? 0);
  // Paused: let the screen turn off as usual.
  useWakeLock(!isPaused(session));
  const keyboard = useKeyboardHeight();
  const screen = useWorkoutScreen(session, now);
  const last = useExerciseProgress(screen?.exercise?.id ?? '')?.history[0]?.sets.map((x) => x.set) ?? [];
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
  const warmup = v.phase === 'warmup';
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

  const counting = v.restLeftSec !== null && v.restLeftSec > 0;
  const main = ((): { label: ReactNode; run: () => unknown } => {
    if (v.paused) return { label: 'Wznów trening', run: () => resumeWorkout(id) };
    if (v.phase === 'warmup') return { label: 'Koniec rozgrzewki', run: () => endWarmup(id) };
    if (v.phase === 'set') return { label: 'Koniec serii', run: () => endSet(id) };
    if (v.phase === 'entry') return { label: 'Zapisz serię', run: () => entry.current?.submit() };
    if (v.nextSetExIdx === null) return { label: 'Zakończ trening', run: finish };
    return {
      label: (
        <>
          {counting ? 'Pomiń przerwę' : 'Start serii'}
          {screen.startsNextExercise ? (
            <span className="btn-sub">następne ćwiczenie</span>
          ) : counting ? (
            <span className="btn-sub">i zacznij serię</span>
          ) : null}
        </>
      ),
      run: () => startSet(id),
    };
  })();

  return (
    <div className="workout">
      <section className="card timer-card">
        <h2 className="ex-name" aria-live="polite">
          {warmup ? 'Rozgrzewka' : ex.name}
        </h2>
        <Timer v={v} exercise={ex} />
        {!warmup && (
          <p className="set-line" aria-live="polite">
            Cel: {formatTarget(ex.type, screen.shownTarget)}
            {ex.unilateral ? <span className="muted"> na stronę</span> : null}
          </p>
        )}
      </section>

      {v.phase === 'entry' && (
        <section className="card">
          <SetEntry
            key={`${v.exIdx}-${v.setNumber}`}
            ref={entry}
            exercise={ex}
            initial={{ ...screen.entryInitial, load: entryChosen === null ? screen.entryInitial.load : parseNumber(entryChosen) }}
            measured={
              screen.measured && (
                <p className="last-time">
                  <span className="muted">Czas serii:</span> <strong>{screen.entryInitial.value} s</strong>
                  {ex.unilateral && <span className="muted"> na stronę</span>}
                </p>
              )
            }
            onSubmit={async (r) => {
              if (v.paused) return;
              await saveSet(id, r);
              setChosen(null);
            }}
          />
          {last[v.setNumber - 1] && (
            <p className="last-time">
              <span className="muted">Ostatnio w tej serii:</span> {formatResult(ex.type, last[v.setNumber - 1]!)}
            </p>
          )}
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

      {/* While a set is being entered, only its own result from last time: no room for more. */}
      {v.phase !== 'entry' && !warmup && <SetTable exercise={ex} planned={v.plannedSets} done={v.setsDone} last={last} onEdit={setEditing} />}

      <section className="dock" style={keyboard > 0 ? { bottom: keyboard } : undefined}>
        <p className="next-line small">
          {warmup ? (
            <>
              <span className="muted">Następne:</span> <strong>{ex.name}</strong> · {formatTarget(ex.type, screen.shownTarget, true)}
            </>
          ) : next && v.nextExercise ? (
            <>
              <span className="muted">Następne:</span> <strong>{next.name}</strong> · {formatTarget(next.type, v.nextExercise.target, true)}
            </>
          ) : (
            <span className="muted">To ostatnie ćwiczenie.</span>
          )}
        </p>
        <div className="main-row">
          <MainButton key={`${v.exIdx}-${v.setNumber}-${v.phase}-${v.paused}`} onPress={main.run}>
            {main.label}
          </MainButton>
          {!v.paused && (
            <button className="btn secondary pause-btn" aria-label="Pauza" onClick={() => pauseWorkout(id)}>
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <rect x="6" y="4" width="4.5" height="16" rx="1.2" />
                <rect x="13.5" y="4" width="4.5" height="16" rx="1.2" />
              </svg>
            </button>
          )}
        </div>
        <div className="row">
          {/* Always the same buttons in the same places; what makes no sense now is disabled. */}
          <button className="btn secondary" disabled={v.restLeftSec === null || v.paused} onClick={() => addRest(id)}>
            +10 s
          </button>
          <button className="btn secondary" onClick={() => setMore(true)}>
            Więcej
          </button>
        </div>
      </section>

      {edited && (
        <Dialog label="Popraw serię" className="sheet" onClose={() => setEditing(null)}>
          <h2>
            Popraw serię {v.setsDone.indexOf(edited) + 1}
            {edited.side ? ` · ${edited.side}` : ''}
          </h2>
          <SetEntry
            exercise={ex}
            initial={{ load: edited.load, value: edited.value }}
            submitLabel="Zapisz poprawkę"
            onSubmit={async (r) => {
              await correctSet(edited.id, r);
              setEditing(null);
            }}
            onCancel={() => setEditing(null)}
          />
        </Dialog>
      )}

      {more && (
        <MoreSheet
          unsaved={v.phase === 'set' || v.phase === 'entry'}
          onClose={() => setMore(false)}
          onExtraSet={v.plannedDone && resting && !v.paused ? () => startSet(id, { extra: true }) : undefined}
          onSkip={resting && !v.paused && !v.plannedDone && !v.isLastExercise ? () => skipExercise(id) : undefined}
          onFinish={finish}
          onDiscard={() => discardWorkout(id)}
          onOpenSettings={onOpenSettings}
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

/**
 * Sets of this exercise next to the ones from the last workout (if there was one). Tap a saved
 * one to correct it. Nothing to compare and nothing saved yet: not shown.
 */
function SetTable({
  exercise,
  planned,
  done,
  last,
  onEdit,
}: {
  exercise: Exercise;
  planned: number;
  done: SetLog[];
  last: SetLog[];
  onEdit: (setId: string) => void;
}) {
  if (done.length === 0 && last.length === 0) return null;
  return (
    <section className="card">
      <table className="set-table">
        <thead>
          <tr>
            <th scope="col">Seria</th>
            {last.length > 0 && <th scope="col">Ostatnio</th>}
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
                  {i + 1} {today?.side ?? sideOfSet(exercise, i)}
                  {i >= planned ? <span className="muted small"> dod.</span> : null}
                </th>
                {last.length > 0 && <td className="muted">{before ? formatResult(exercise.type, before) : '–'}</td>}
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
  onExtraSet,
  onSkip,
  onFinish,
  onDiscard,
  onOpenSettings,
}: {
  unsaved: boolean;
  onClose: () => void;
  onExtraSet?: () => unknown;
  onSkip?: () => unknown;
  onFinish: () => unknown;
  onDiscard: () => unknown;
  onOpenSettings: () => void;
}) {
  const [confirm, setConfirm] = useState<'finish' | 'discard' | null>(null);
  const pick = (action: () => unknown) => () => {
    void action();
    onClose();
  };

  return (
    <Dialog label="Więcej" className="sheet" onClose={onClose}>
        {confirm === null ? (
          <>
            {onExtraSet && <button className="btn secondary" onClick={pick(onExtraSet)}>Seria dodatkowa</button>}
            {onSkip && <button className="btn secondary" onClick={pick(onSkip)}>Pomiń ćwiczenie</button>}
            <button className="btn secondary" onClick={() => setConfirm('finish')}>Zakończ trening</button>
            <button className="btn secondary danger-text" onClick={() => setConfirm('discard')}>Odrzuć trening</button>
            <button className="btn secondary" onClick={pick(onOpenSettings)}>Ustawienia</button>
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
    </Dialog>
  );
}

/** What is happening and which set it is about: "Seria 2/3", "Przerwa · seria 2/3 · P". */
function phaseTitle(v: WorkoutView, exercise: Exercise): string {
  if (v.phase === 'warmup') return v.paused ? 'Pauza' : ''; // the heading says it
  // After the last planned set it stays 3/3: the next one belongs to another exercise.
  const resting = v.phase === 'ready' || v.phase === 'rest';
  const number = resting && v.plannedDone ? v.setsDone.length : v.setNumber;
  const side = sideOfSet(exercise, number - 1);
  const set = (number > v.plannedSets ? 'seria dodatkowa' : `seria ${number}/${v.plannedSets}`) + (side ? ` · ${side}` : '');
  if (v.paused) return `Pauza · ${set}`;
  if (v.phase === 'set') return set.replace('s', 'S');
  return `${v.phase === 'ready' ? 'Gotowa?' : 'Przerwa'} · ${set}`;
}

/** While paused it is frozen at the moment of pausing: what it shows continues after "Wznów". */
function Timer({ v, exercise }: { v: WorkoutView; exercise: Exercise }) {
  const title = phaseTitle(v, exercise);
  const over = v.restLeftSec !== null && v.restLeftSec < 0;
  const shown = v.restLeftSec === null ? v.phaseElapsedSec : Math.abs(v.restLeftSec);
  return (
    <div className={`timer ${v.paused ? 'paused' : over ? 'over' : ''}`}>
      {title && <span className="timer-label" aria-live="polite">{title}</span>}
      <span className="timer-digits">{over ? '+' : ''}{formatDuration(shown)}</span>
    </div>
  );
}
