import { useState, type ReactNode } from 'react';
import {
  addRest,
  chooseLoad,
  correctSet,
  discardWorkout,
  endSet,
  endWarmup,
  finishWorkout,
  formatDuration,
  goToExercise,
  isPaused,
  parseNumber,
  pauseWorkout,
  resumeWorkout,
  saveSet,
  sideOfSet,
  skipExercise,
  startSet,
  useExercise,
  useExerciseProgress,
  useWorkoutScreen,
  type Exercise,
  type Session,
  type SetLog,
  type WorkoutScreen,
  type WorkoutView,
} from '../../../core';
import { Dialog, useSettled } from '../../components';
import { formatResult, formatTarget } from '../../format';
import { useKeyboardHeight, useNow, useWakeLock } from '../../hooks';
import { LoadStepper, loadLabel, loadText, SetEntry } from './SetEntry';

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
  // A set just done is saved in a window over the rest; the screen behind is already as it will
  // be after saving. After the last set of an exercise it is about the next one.
  const saving = screen?.view.phase === 'entry';
  const doneAfter = screen ? screen.view.setsDone.length + (saving ? 1 : 0) : 0;
  const plannedDone = !!screen && doneAfter >= screen.view.plannedSets;
  const onNext = !!screen?.nextExercise && (saving ? plannedDone : screen.startsNextExercise);
  const last = useLastSets(screen?.exercise?.id);
  const lastOfNext = useLastSets(onNext ? screen?.nextExercise?.id : undefined);
  const afterNext = useExercise(screen ? screen.view.afterNextExercise?.exerciseId : undefined);
  const [editing, setEditing] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  // The set whose window was closed with "Później"; the main button opens it again.
  const [later, setLater] = useState<string | null>(null);
  // The load typed in the window for saving a set; the target follows it.
  const [entryLoad, setEntryLoad] = useState<{ set: string; load: number | null } | null>(null);
  // The load field of the rest exactly as typed ("42,"); the number itself is saved at once.
  const [typed, setTyped] = useState<{ exIdx: number; text: string } | null>(null);

  if (!screen) return null;
  const { view: v, exercise: ex, nextExercise: next } = screen;
  if (!ex) return <p className="error">Brak ćwiczenia w bazie.</p>;
  const id = session.id;
  const resting = v.phase === 'ready' || v.phase === 'rest';
  const warmup = v.phase === 'warmup';
  const upNext = warmup ? ex : onNext ? afterNext : next;
  const isLast = !warmup && !(onNext ? v.afterNextExercise : v.nextExercise);
  const edited = v.setsDone.find((s) => s.id === editing);

  async function finish() {
    await finishWorkout(id);
    onFinished(id);
  }

  const setKey = `${v.exIdx}-${v.setNumber}`;
  const entryTarget = entryLoad?.set === `${id}-${setKey}` ? screen.targetWith(entryLoad.load) : screen.target;
  const entryOpen = saving && !v.paused && later !== setKey;

  // The exercise and proposed load of the set that "Start serii" begins.
  const coming = onNext ? next : ex;
  const comingIdx = saving ? (onNext ? v.nextExIdx : plannedDone ? null : v.exIdx) : v.nextSetExIdx;
  const comingLoad = onNext ? screen.nextExerciseLoad : screen.entryInitial.load;
  const comingText = typed?.exIdx === comingIdx ? typed.text : loadText(v.chosen?.exIdx === comingIdx ? v.chosen.load : comingLoad);

  function changeLoad(text: string) {
    setTyped({ exIdx: v.nextSetExIdx!, text });
    const load = parseNumber(text);
    void chooseLoad(id, load !== null && load >= 0 ? load : null);
  }

  const shown =
    onNext && next && v.nextExercise
      ? { exercise: next, planned: v.nextExercise.plannedSets, done: screen.nextExerciseDone, target: screen.nextExerciseTarget ?? v.nextExercise.target }
      : { exercise: ex, planned: v.plannedSets, done: v.setsDone, target: saving && !plannedDone ? screen.targetAfter : screen.target };
  // With all sets done and nothing after them it stays 3/3.
  const finished = (resting || saving) && comingIdx === null;
  const setNumber = (onNext ? screen.nextExerciseDone.length : doneAfter) + (finished ? 0 : 1);

  const counting = v.restLeftSec !== null && v.restLeftSec > 0;
  // `quiet` = only a frame: while the rest is counting down, nothing should hurry.
  const main = ((): { label: string; run: () => unknown; quiet?: boolean } => {
    if (v.paused) return { label: 'Wznów trening', run: () => resumeWorkout(id) };
    if (v.phase === 'warmup') return { label: 'Koniec rozgrzewki', run: () => endWarmup(id) };
    if (v.phase === 'set') return { label: 'Koniec serii', run: () => endSet(id) };
    if (saving && !entryOpen) return { label: 'Zapisz serię', run: () => setLater(null) };
    if (comingIdx === null) return { label: 'Zakończ trening', run: finish };
    return { label: 'Start serii', run: () => startSet(id), quiet: counting };
  })();

  return (
    <div className="workout">
      <section className="card timer-card">
        <h2 className="ex-name" aria-live="polite">
          {warmup ? 'Rozgrzewka' : shown.exercise.name}
        </h2>
        <Timer v={v} set={setTitle(shown.exercise, setNumber, shown.planned)} />
        {!warmup && (
          <p className="set-line" aria-live="polite">
            Cel: {formatTarget(shown.exercise.type, shown.target)}
            {shown.exercise.unilateral ? <span className="muted"> na stronę</span> : null}
          </p>
        )}
      </section>

      {resting && !v.paused && comingIdx !== null && coming && (
        <section className="card entry">
          <LoadStepper
            exercise={coming}
            label={`Następna seria: ${loadLabel(coming).toLowerCase()}`}
            value={comingText}
            onChange={changeLoad}
          />
        </section>
      )}

      {/* Under the window: the exercise being saved, also after its last set, when the clock is about the next one. */}
      {entryOpen ? (
        <SetTable name={onNext ? ex.name : undefined} exercise={ex} planned={v.plannedSets} done={v.setsDone} last={last} current={v.setNumber} onEdit={setEditing} />
      ) : !warmup && (
        <SetTable exercise={shown.exercise} planned={shown.planned} done={shown.done} last={onNext ? lastOfNext : last} current={finished ? null : setNumber} onEdit={setEditing} />
      )}

      <section className="dock" style={keyboard > 0 ? { bottom: keyboard } : undefined}>
        <p className="next-line small">
          {upNext ? (
            <>
              <span className="muted">Następne ćwiczenie:</span> <strong>{upNext.name}</strong>
            </>
          ) : (
            <span className="muted">{isLast ? 'To ostatnie ćwiczenie.' : '\u00a0'}</span>
          )}
        </p>
        <div className="main-row">
          <MainButton key={`${setKey}-${v.phase}-${v.paused}-${entryOpen}`} onPress={main.run} quiet={main.quiet}>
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
          {/* Without a rest to lengthen "Więcej" takes the whole row. */}
          {v.restLeftSec !== null && !v.paused && (
            <button className="btn secondary" onClick={() => addRest(id)}>
              +10 s
            </button>
          )}
          <button className="btn secondary" onClick={() => setMore(true)}>
            Więcej
          </button>
        </div>
      </section>

      {entryOpen && (
        <Dialog label="Zapisz serię" className="sheet solo" tapOutside={false} onClose={() => { setEntryLoad(null); setLater(setKey); }}>
          <h2>{ex.name}</h2>
          <p className="muted">
            {capital(setTitle(ex, v.setNumber, v.plannedSets))} · cel: {formatTarget(ex.type, entryTarget)}
          </p>
          <SetEntry
            key={setKey}
            exercise={ex}
            initial={screen.entryInitial}
            suggested={entryTarget.value}
            onLoadChange={(load) => setEntryLoad({ set: `${id}-${setKey}`, load })}
            measured={screen.measured}
            last={last[v.setNumber - 1] && formatResult(ex.type, last[v.setNumber - 1]!)}
            boxes
            submitLabel="Zapisz serię"
            onSubmit={async (r) => {
              await saveSet(id, r);
              setTyped(null);
            }}
            cancelLabel="Później"
            onCancel={() => {
              // Opened again, the window starts from the saved load.
              setEntryLoad(null);
              setLater(setKey);
            }}
          />
        </Dialog>
      )}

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
          extraSetLabel={onNext ? `Seria dodatkowa: ${ex.name}` : 'Seria dodatkowa'}
          onCorrectLast={onNext && !saving && v.setsDone.length > 0 ? () => setEditing(v.setsDone[v.setsDone.length - 1]!.id) : undefined}
          exercises={screen.exercises}
          goToBlocked={v.paused ? 'Najpierw wznów trening.' : resting || warmup ? null : 'Najpierw zakończ i zapisz bieżącą serię.'}
          onGoTo={(index) => goToExercise(id, index)}
          onExtraSet={v.plannedDone && comingIdx !== v.exIdx && resting && !v.paused ? () => startSet(id, { extra: true }) : undefined}
          // The one the screen is about. The only one left, just begun, is not skipped: the workout is finished.
          onSkip={resting && !v.paused && (onNext || (!v.plannedDone && v.nextExIdx !== null)) ? () => skipExercise(id) : undefined}
          onFinish={finish}
          onDiscard={() => discardWorkout(id)}
          onOpenSettings={onOpenSettings}
        />
      )}
    </div>
  );
}

/** Sets of the exercise in its last workout; empty while loading. */
function useLastSets(exerciseId = ''): SetLog[] {
  const progress = useExerciseProgress(exerciseId);
  return progress?.exercise.id === exerciseId ? (progress.history[0]?.sets.map((x) => x.set) ?? []) : [];
}

/**
 * The one main button. It changes meaning in place, so for a moment after each change (it is
 * remounted by its key) it ignores taps: a double tap must not also do the next step.
 */
function MainButton({ onPress, quiet = false, children }: { onPress: () => unknown; quiet?: boolean; children: ReactNode }) {
  const ready = useSettled();
  return (
    <button className={`btn big ${quiet ? 'secondary' : ''}`} disabled={!ready} onClick={onPress}>
      {children}
    </button>
  );
}

/**
 * Sets of this exercise next to the ones from the last workout (if there was one). Tap a saved
 * one to correct it. Nothing to compare and nothing saved yet: not shown.
 */
function SetTable({
  name,
  exercise,
  planned,
  done,
  last,
  current,
  onEdit,
}: {
  /** Heading, when the exercise is not the one named at the clock. */
  name?: string;
  exercise: Exercise;
  planned: number;
  done: SetLog[];
  last: SetLog[];
  /** Number of the set being done or coming next. */
  current: number | null;
  onEdit: (setId: string) => void;
}) {
  if (done.length === 0 && last.length === 0) return null;
  return (
    <section className="card">
      <table className="set-table">
        {name && <caption>{name}</caption>}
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
              <tr key={i} aria-current={i + 1 === current ? 'step' : undefined}>
                <th scope="row">
                  {i + 1} {today?.side ?? sideOfSet(exercise, i)}
                  {i >= planned ? <span className="muted small"> dod.</span> : null}
                </th>
                {last.length > 0 && <td className="muted">{before ? formatResult(exercise.type, before) : '–'}</td>}
                <td>
                  {today ? (
                    <button className="link" aria-label={`Popraw serię ${i + 1}: ${formatResult(exercise.type, today)}`} onClick={() => onEdit(today.id)}>
                      {formatResult(exercise.type, today)}
                      <PencilIcon />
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

/** All exercises of the workout: an arrow = still to do, a tick = done. A tap goes to the exercise. */
function ExerciseList({
  exercises,
  disabled,
  onPick,
}: {
  exercises: WorkoutScreen['exercises'];
  disabled: boolean;
  onPick: (index: number) => void;
}) {
  return (
    <ul className="list exercise-list">
      {exercises.map((e) => {
        const state = { todo: 'do zrobienia', done: 'zrobione', skipped: 'pominięte' }[e.status];
        const sets = `${e.setsDone}/${e.plannedSets}`;
        return (
          <li key={e.index} className={`tap-row ${e.status}`}>
            <button
              disabled={disabled}
              aria-current={e.current ? 'step' : undefined}
              aria-label={`${e.name}, ${state}, serie ${sets}`}
              onClick={() => onPick(e.index)}
            >
              <span>
                {e.name}{' '}
                <span className="muted small">
                  {[e.current && 'teraz', e.status === 'skipped' && state, (e.setsDone > 0 || e.status === 'todo') && sets].filter(Boolean).join(' · ')}
                </span>
              </span>
              <StatusIcon done={e.status === 'done'} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function StatusIcon({ done }: { done: boolean }) {
  return (
    <svg className="status-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={done ? 'M5 12.5l4.5 4.5L19 7.5' : 'M5 12h14M13 6l6 6-6 6'} />
    </svg>
  );
}

/** Rare actions, in a sheet from the bottom. Ending the workout either way is confirmed here. */
function MoreSheet({
  unsaved,
  exercises,
  goToBlocked,
  onGoTo,
  onClose,
  extraSetLabel,
  onExtraSet,
  onCorrectLast,
  onSkip,
  onFinish,
  onDiscard,
  onOpenSettings,
}: {
  unsaved: boolean;
  exercises: WorkoutScreen['exercises'];
  /** Why another exercise cannot be chosen now; null = it can. */
  goToBlocked: string | null;
  onGoTo: (index: number) => unknown;
  onClose: () => void;
  extraSetLabel: string;
  onExtraSet?: () => unknown;
  onCorrectLast?: () => unknown;
  onSkip?: () => unknown;
  onFinish: () => unknown;
  onDiscard: () => unknown;
  onOpenSettings: () => void;
}) {
  const [confirm, setConfirm] = useState<'exercises' | 'finish' | 'discard' | null>(null);
  const pick = (action: () => unknown) => () => {
    void action();
    onClose();
  };

  return (
    <Dialog label="Więcej" className="sheet" onClose={onClose}>
        {confirm === null ? (
          <>
            <button className="btn secondary" onClick={() => setConfirm('exercises')}>
              Ćwiczenia · {exercises.filter((e) => e.status === 'done').length}/{exercises.length}
            </button>
            {onExtraSet && <button className="btn secondary" onClick={pick(onExtraSet)}>{extraSetLabel}</button>}
            {onCorrectLast && <button className="btn secondary" onClick={pick(onCorrectLast)}>Popraw ostatnią serię</button>}
            {onSkip && <button className="btn secondary" onClick={pick(onSkip)}>Pomiń ćwiczenie</button>}
            <button className="btn secondary" onClick={() => setConfirm('finish')}>Zakończ trening</button>
            <button className="btn secondary danger-text" onClick={() => setConfirm('discard')}>Odrzuć trening</button>
            <button className="btn secondary" onClick={pick(onOpenSettings)}>Ustawienia</button>
            <button className="btn quiet" onClick={onClose}>Zamknij</button>
          </>
        ) : confirm === 'exercises' ? (
          <>
            <h2>Ćwiczenia</h2>
            {goToBlocked && <p className="muted">{goToBlocked}</p>}
            <ExerciseList exercises={exercises} disabled={goToBlocked !== null} onPick={(index) => pick(() => onGoTo(index))()} />
            <button className="btn secondary" onClick={() => setConfirm(null)}>Wróć</button>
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

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "seria 2/3", "seria 2/3 · P", "seria dodatkowa". */
function setTitle(exercise: Exercise, number: number, planned: number): string {
  const side = sideOfSet(exercise, number - 1);
  return (number > planned ? 'seria dodatkowa' : `seria ${number}/${planned}`) + (side ? ` · ${side}` : '');
}

/** While paused it is frozen at the moment of pausing: what it shows continues after "Wznów". */
function Timer({ v, set }: { v: WorkoutView; set: string }) {
  const over = v.restLeftSec !== null && v.restLeftSec < 0;
  const shown = v.restLeftSec === null ? v.phaseElapsedSec : Math.abs(v.restLeftSec);
  // In the warm-up the heading already says it.
  const word = v.paused ? 'Pauza' : v.phase === 'warmup' || v.phase === 'set' ? '' : 'Przerwa';
  const title = v.phase === 'warmup' ? word : word ? `${word} · ${set}` : capital(set);
  return (
    <div className={`timer ${v.paused ? 'paused' : over ? 'over' : ''}`}>
      {title && <span className="timer-label" aria-live="polite">{title}</span>}
      <span className="timer-digits">{over ? '+' : ''}{formatDuration(shown)}</span>
    </div>
  );
}

function PencilIcon() {
  return (
    <svg className="pencil" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 3L8 18.5 4 20z" />
    </svg>
  );
}
