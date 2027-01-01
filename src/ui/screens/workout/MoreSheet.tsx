import { useState } from 'react';
import type { WorkoutScreen } from '../../../core';
import { CheckIcon, ChevronIcon, Dialog } from '../../components';
import { T } from '../../texts';

/** Rare actions, in a window from the bottom. Ending the workout either way is confirmed here. */
export function MoreSheet({
  unsaved,
  exercises,
  goToBlocked,
  onGoTo,
  onClose,
  skipLabel,
  onSkip,
  extraSetLabel,
  onExtraSet,
  onCorrectLast,
  onSaveAndFinish,
  onFinish,
  onDiscard,
}: {
  /** The set running or not saved yet, as in "Lat pulldown, seria 1/3"; null = there is none. */
  unsaved: string | null;
  exercises: WorkoutScreen['exercises'];
  /** Why another exercise cannot be chosen now; null = it can. */
  goToBlocked: string | null;
  onGoTo: (index: number) => unknown;
  onClose: () => void;
  /** Without its handler an action is not possible now, and not shown. */
  skipLabel: string;
  onSkip?: () => unknown;
  extraSetLabel: string;
  onExtraSet?: () => unknown;
  onCorrectLast?: () => unknown;
  /** Ends the set and opens the window for saving it; the workout ends once it is saved. */
  onSaveAndFinish: () => unknown;
  onFinish: () => unknown;
  onDiscard: () => unknown;
}) {
  const [page, setPage] = useState<'more' | 'exercises' | 'finish' | 'discard'>('more');
  const pick = (action: () => unknown) => () => {
    void action();
    onClose();
  };
  const back = (look: string) => (
    <button className={`btn ${look}`} onClick={() => setPage('more')}>
      {T.common.back}
    </button>
  );
  const done = T.common.place(exercises.filter((e) => e.status === 'done').length, exercises.length);
  const actions = [
    { label: skipLabel, run: onSkip },
    { label: extraSetLabel, run: onExtraSet },
    { label: T.workout.correctLast, run: onCorrectLast },
  ].flatMap(({ label, run }) => (run ? [{ label, run }] : []));

  return (
    <Dialog label={T.workout.more} className="sheet" onClose={onClose}>
      {page === 'more' && (
        <>
          <h2>{T.workout.more}</h2>
          <div className="sheet-scroll">
            <ul className="sheet-card sheet-rows">
              <li>
                <button onClick={() => setPage('exercises')}>
                  <span>{T.workout.exercises}</span> <span className="caps">{done}</span>
                  <ChevronIcon />
                </button>
              </li>
            </ul>
            {actions.length > 0 && (
              <ul className="sheet-card sheet-rows">
                {actions.map(({ label, run }) => (
                  <li key={label}>
                    <button onClick={pick(run)}>
                      <span>{label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="sheet-pair">
            <button className="btn flat" onClick={() => setPage('discard')}>
              {T.workout.discard}
            </button>
            <button className="btn raised" onClick={() => setPage('finish')}>
              {T.workout.finish}
            </button>
          </div>
          <button className="btn raised low" onClick={onClose}>
            {T.common.close}
          </button>
        </>
      )}

      {page === 'exercises' && (
        <>
          <h2>
            {T.workout.exercises} <span className="caps">{done}</span>
          </h2>
          {goToBlocked && <p>{goToBlocked}</p>}
          <div className="sheet-scroll">
            <ExerciseList exercises={exercises} disabled={goToBlocked !== null} onPick={(index) => pick(() => onGoTo(index))()} />
          </div>
          {back('raised mid')}
        </>
      )}

      {page === 'finish' &&
        (unsaved ? (
          <>
            <h2>{T.workout.askSaveSet}</h2>
            <p>{T.workout.setNotSaved(unsaved)}</p>
            <button className="btn action" onClick={pick(onSaveAndFinish)}>
              {T.workout.saveAndFinish}
            </button>
            <div className="sheet-pair">
              {back('raised')}
              <button className="btn raised" onClick={pick(onFinish)}>
                {T.workout.finishWithout}
              </button>
            </div>
          </>
        ) : (
          <>
            <h2>{T.workout.askFinish}</h2>
            <div className="sheet-pair ask">
              {back('raised narrow')}
              <button className="btn action" onClick={pick(onFinish)}>
                {T.common.finish}
              </button>
            </div>
          </>
        ))}

      {page === 'discard' && (
        <>
          <h2>{T.workout.askDiscard}</h2>
          <p>
            {T.workout.setsGone}
            <br />
            <strong>{T.common.noUndo}</strong>
          </p>
          <div className="sheet-pair ask">
            {back('action')}
            <button className="btn raised" onClick={pick(onDiscard)}>
              {T.workout.discardShort}
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}

/** All exercises of the workout: an arrow = can still be done, a green tick = done. A tap goes to the exercise. */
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
    <ul className="sheet-card sheet-rows exercise-list">
      {exercises.map((e) => {
        const state = T.workout.states[e.status];
        const sets = `${e.setsDone}/${e.plannedSets}`;
        return (
          <li key={e.index} className={e.status}>
            <button
              disabled={disabled}
              aria-current={e.current ? 'step' : undefined}
              aria-label={T.workout.exerciseState(e.name, state, sets)}
              onClick={() => onPick(e.index)}
            >
              <span>{e.name}</span>
              <span className="caps">
                {[e.current && T.workout.now, e.status === 'skipped' && state, (e.setsDone > 0 || e.status !== 'skipped') && sets].filter(Boolean).join(' · ')}
              </span>
              {e.status === 'done' ? <CheckIcon /> : <ChevronIcon />}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
