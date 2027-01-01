import { useState, type CSSProperties, type ReactNode } from 'react';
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
  setEntryRules,
  sideOfSet,
  skipExercise,
  startSet,
  useExerciseProgress,
  useWorkoutScreen,
  type Exercise,
  type MainAction,
  type Session,
  type SetLog,
  type WorkoutView,
} from '../../../core';
import { CheckIcon, PencilIcon, useSettled } from '../../components';
import { formatResult, formatTarget } from '../../format';
import { useKeyboardHeight, useNow, useWakeLock } from '../../hooks';
import { LoadField, loadText } from './LoadField';
import { MoreSheet } from './MoreSheet';
import { SetWindow } from './SetWindow';
import { T } from '../../texts';

/**
 * The workout in progress. What happens now is at the top; the main button is always in the same
 * place at the bottom, so it can be found without looking. Rare actions are under "Więcej".
 */
export function ActiveWorkout({
  session,
  onFinished,
}: {
  session: Session;
  onFinished: (id: string) => void;
}) {
  const now = useNow();
  // Paused: let the screen turn off as usual.
  useWakeLock(!isPaused(session));
  const keyboard = useKeyboardHeight();
  const screen = useWorkoutScreen(session, now);
  const last = useLastSets(screen?.exercise?.id);
  const lastOfNext = useLastSets(screen?.aboutNext ? screen.nextExercise?.id : undefined);
  const [editing, setEditing] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  // The set whose window was closed with "Później"; the main button opens it again.
  const [later, setLater] = useState<string | null>(null);
  // "Zapisz i zakończ": the workout ends when the set is saved; "Później" calls it off.
  const [finishing, setFinishing] = useState(false);
  // The load typed in the window for saving a set; the target follows it.
  const [entryLoad, setEntryLoad] = useState<{ set: string; load: number | null } | null>(null);
  // The load field of the rest exactly as typed ("42,"); the number itself is saved at once.
  const [typed, setTyped] = useState<{ exIdx: number; text: string } | null>(null);

  if (!screen) return null;
  const { view: v, exercise: ex, aboutNext: onNext, shown, coming, upNext, isLast, blocked } = screen;
  if (!ex || !shown) return <p className="error">{T.workout.missingExercise}</p>;
  const id = session.id;
  const resting = v.phase === 'ready' || v.phase === 'rest';
  const warmup = v.phase === 'warmup';
  // A set just done is saved in a window over the rest.
  const saving = v.phase === 'entry';
  // The table may also be about the next exercise, when it was left in the middle.
  const editedExercise = v.setsDone.some((s) => s.id === editing) ? ex : shown.exercise;
  const editedSets = editedExercise === ex ? v.setsDone : shown.setsDone;
  const edited = editedSets.find((s) => s.id === editing);

  async function finish() {
    await finishWorkout(id);
    onFinished(id);
  }

  /** The set ends now; the workout only once its result is saved in the window that opens. */
  async function saveAndFinish() {
    setFinishing(true);
    setLater(null);
    if (v.paused) await resumeWorkout(id);
    await endSet(id);
  }

  const setKey = `${v.exIdx}-${v.setNumber}`;
  const entryTarget = entryLoad?.set === `${id}-${setKey}` ? screen.targetWith(entryLoad.load) : screen.target;
  const entryOpen = saving && !v.paused && later !== setKey;

  const comingText = coming ? (typed?.exIdx === coming.exIdx ? typed.text : loadText(coming.load)) : '';

  function changeLoad(text: string) {
    setTyped({ exIdx: coming!.exIdx, text });
    const load = parseNumber(text);
    void chooseLoad(id, load !== null && load >= 0 ? load : null);
  }

  const counting = v.restLeftSec !== null && v.restLeftSec > 0;
  // `quiet` = not orange: while the rest is counting down, nothing should hurry.
  const mainButton: Record<MainAction, { label: string; run: () => unknown; quiet?: boolean }> = {
    resume: { label: T.workout.resume, run: () => resumeWorkout(id) },
    endWarmup: { label: T.workout.endWarmup, run: () => endWarmup(id) },
    endSet: { label: T.workout.endSet, run: () => endSet(id) },
    saveSet: { label: T.workout.saveSet, run: () => setLater(null) },
    finish: { label: T.workout.finish, run: finish },
    startSet: { label: T.workout.startSet, run: () => startSet(id), quiet: counting },
  };
  // Behind the window for saving a set the button is already the one that comes after it.
  const main = mainButton[(entryOpen && screen.actionAfterSave) || screen.mainAction];

  return (
    <div className="workout">
      {screen.mainAction === 'finish' ? (
        <section className="card all-done">
          <span className="done-mark">
            <CheckIcon />
          </span>
          <h2 aria-live="polite">{T.workout.allDone}</h2>
        </section>
      ) : (
        <section className="card timer-card">
          <h2 className="ex-name" aria-live="polite">
            {warmup ? T.workout.warmup : shown.exercise.name}
          </h2>
          <Timer v={v} set={setTitle(shown.exercise, shown.setNumber, shown.plannedSets)} />
          {/* Only during a set: in a rest only the coming load is set. */}
          {v.phase === 'set' && (
            <p className="set-goal" aria-live="polite">
              <span className="caps">{T.workout.target}</span> <strong>{formatTarget(shown.exercise.type, shown.target)}</strong>
              {shown.exercise.unilateral && <span className="caps"> {T.workout.perSide}</span>}
            </p>
          )}
        </section>
      )}

      {resting && !v.paused && coming && (
        <section className="card next-set">
          <p className="caps">
            <span>{T.workout.nextSet}</span> <span>{loadNote(coming.exercise)}</span>
          </p>
          <LoadField exercise={coming.exercise} value={comingText} onChange={changeLoad} />
        </section>
      )}

      {/* Under the window: the exercise being saved, also after its last set, when the clock is about the next one. */}
      {entryOpen ? (
        <SetTable name={onNext ? ex.name : undefined} exercise={ex} planned={v.plannedSets} done={v.setsDone} last={last} current={v.setNumber} onEdit={setEditing} />
      ) : !warmup && (
        <SetTable
          name={screen.mainAction === 'finish' ? shown.exercise.name : undefined}
          exercise={shown.exercise}
          planned={shown.plannedSets}
          done={shown.setsDone}
          last={onNext ? lastOfNext : last}
          current={shown.finished ? null : shown.setNumber}
          onEdit={setEditing}
        />
      )}

      <section className="dock" style={keyboard > 0 ? { bottom: keyboard } : undefined}>
        <p className="next-line">
          {upNext ? (
            <>
              <span className="caps">{T.workout.next}</span> <strong>{upNext.name}</strong>
            </>
          ) : (
            isLast && !shown.finished && <span className="caps">{T.workout.lastExercise}</span>
          )}
        </p>
        <div className="main-row">
          <MainButton key={`${setKey}-${v.phase}-${v.paused}-${entryOpen}`} onPress={main.run} quiet={main.quiet}>
            {main.label}
          </MainButton>
          {!v.paused && (
            <button className="btn raised pause-btn" aria-label={T.workout.pause} onClick={() => pauseWorkout(id)}>
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <rect x="6" y="4" width="4.5" height="16" rx="1.2" />
                <rect x="13.5" y="4" width="4.5" height="16" rx="1.2" />
              </svg>
            </button>
          )}
        </div>
        <div className="more-row">
          {/* Without a rest to lengthen "Więcej" takes the whole row. */}
          {v.restLeftSec !== null && !v.paused && (
            <button className="btn raised low" onClick={() => addRest(id)}>
              {T.workout.moreRest}
            </button>
          )}
          <button className="btn raised low" onClick={() => setMore(true)}>
            {T.workout.more}
          </button>
        </div>
      </section>

      {entryOpen && (
        <SetWindow
          key={setKey}
          label={T.workout.saveSet}
          note={setTitle(ex, v.setNumber, v.plannedSets)}
          exercise={ex}
          initial={screen.entryInitial}
          goal={entryTarget.value}
          measured={screen.measured}
          onLoadChange={(load) => setEntryLoad({ set: `${id}-${setKey}`, load })}
          submitLabel={T.workout.saveSet}
          onSubmit={async (r) => {
            await saveSet(id, r);
            setTyped(null);
            if (finishing) await finish();
          }}
          cancelLabel={T.workout.later}
          onCancel={() => {
            // Opened again, the window starts from the saved load.
            setEntryLoad(null);
            setLater(setKey);
            setFinishing(false);
          }}
        />
      )}

      {edited && (
        <SetWindow
          key={edited.id}
          label={T.workout.correctSet}
          note={T.workout.correctSetNumber(editedSets.indexOf(edited) + 1) + (edited.side ? ` · ${T.results.sides[edited.side]}` : '')}
          exercise={editedExercise}
          initial={{ load: edited.load, value: edited.value }}
          loadOpen
          submitLabel={T.common.save}
          onSubmit={async (r) => {
            await correctSet(edited.id, r);
            setEditing(null);
          }}
          cancelLabel={T.common.cancel}
          onCancel={() => setEditing(null)}
        />
      )}

      {more && (
        <MoreSheet
          unsaved={v.phase === 'set' || saving ? `${ex.name}, ${setTitle(ex, v.setNumber, v.plannedSets)}` : null}
          onClose={() => setMore(false)}
          exercises={screen.exercises}
          goToBlocked={blocked.goTo && { paused: T.workout.resumeFirst, unsavedSet: T.workout.saveSetFirst }[blocked.goTo]}
          onGoTo={(index) => goToExercise(id, index)}
          skipLabel={T.workout.skip(shown.exercise.name)}
          onSkip={blocked.skip === null ? () => skipExercise(id) : undefined}
          extraSetLabel={T.workout.extraSetOf(ex.name)}
          onExtraSet={blocked.extraSet === null ? () => startSet(id, { extra: true }) : undefined}
          onCorrectLast={blocked.correctLast === null ? () => setEditing(v.setsDone[v.setsDone.length - 1]!.id) : undefined}
          onSaveAndFinish={saveAndFinish}
          onFinish={finish}
          onDiscard={() => discardWorkout(id)}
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
    <button className={`btn big ${quiet ? 'raised' : 'action'}`} disabled={!ready} onClick={onPress}>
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
    <section className="card sets-card">
      <table className="set-table">
        {name && <caption>{name}</caption>}
        <thead>
          <tr>
            <th scope="col">{T.workout.set}</th>
            {last.length > 0 && <th scope="col">{T.workout.lastTime}</th>}
            <th scope="col">{T.workout.today}</th>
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
                  {i >= planned ? <span className="muted small"> {T.workout.extraShort}</span> : null}
                </th>
                {last.length > 0 && <td className="muted">{before ? formatResult(exercise.type, before) : '–'}</td>}
                <td>
                  {today ? (
                    <button className="link" aria-label={T.workout.correctSetResult(i + 1, formatResult(exercise.type, today))} onClick={() => onEdit(today.id)}>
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

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "seria 2/3", "seria 2/3 · P", "seria dodatkowa". */
function setTitle(exercise: Exercise, number: number, planned: number): string {
  const side = sideOfSet(exercise, number - 1);
  return (number > planned ? T.workout.extraSet : T.workout.setOf(number, planned)) + (side ? ` · ${T.results.sides[side]}` : '');
}

/** What the load of the coming set means, unless it is simply the weight. */
function loadNote(exercise: Exercise): string {
  const kind = exercise.type === 'assisted' ? T.workout.assistanceInside : setEntryRules(exercise).loadOptional ? T.workout.loadInside : '';
  return [kind, exercise.unilateral ? T.workout.perSide : ''].filter(Boolean).join(' · ');
}

/** While paused it is frozen at the moment of pausing: what it shows continues after "Wznów". */
function Timer({ v, set }: { v: WorkoutView; set: string }) {
  const shown = v.restLeftSec === null ? v.phaseElapsedSec : Math.abs(v.restLeftSec);
  const digits = (v.restLeftSec !== null && v.restLeftSec < 0 ? '+' : '') + formatDuration(shown);
  // In the warm-up the heading already says it.
  const word = v.paused ? T.workout.pause : v.phase === 'warmup' || v.phase === 'set' ? '' : T.workout.rest;
  const title = v.phase === 'warmup' ? word : word ? `${word} · ${set}` : capital(set);
  return (
    <div className={`timer ${v.paused ? 'paused' : ''}`}>
      {title && <span className="timer-label" aria-live="polite">{title}</span>}
      {/* The number of signs: an hour, or a narrow phone, makes the digits smaller, never cut. */}
      <span className="timer-digits" style={{ '--signs': digits.length } as CSSProperties}>{digits}</span>
    </div>
  );
}
