import { useRef, useState } from 'react';
import { changeSets, formatDuration, setChanges, type TypedSet, type WorkoutSummaryView } from '../../core';
import { ChevronIcon, CrossIcon, Dialog, PlusIcon, QuestionIcon } from '../components';
import { formatResult, formatSets } from '../format';
import { RoundButton } from './DayHistory';
import { SetsForm, SkipExercise } from './progress/SetsForm';
import { RemoveFromDay } from './RemoveFromDay';
import { T } from '../texts';

/* The exercises of a finished workout: the same on its summary and in „Historia treningu”. */

/** One exercise of a finished workout. */
export type Done = WorkoutSummaryView['exercises'][number];

/** An exercise with its results; a tap opens its sets. Without `records` there is no mark of a record. */
export function ExerciseRow({ done: { exercise, skipped, sets }, records = true, onOpen }: { done: Done; records?: boolean; onOpen: () => void }) {
  if (sets.length === 0)
    return (
      <li className="left-out">
        <button aria-label={T.finished.addSetsTo(exercise.name, skipped ? T.finished.skipped : T.finished.noSets)} onClick={onOpen}>
          <span className="what">
            <b>{exercise.name}</b>
            <span>{skipped ? T.finished.skipped : T.finished.noSets}</span>
          </span>
          <PlusIcon />
        </button>
      </li>
    );
  return (
    <li>
      <button onClick={onOpen}>
        <span className="what">
          <span className="name">
            <b>{exercise.name}</b>
            {records && sets.some((s) => s.isRecord) && <span className="record">{T.results.record}</span>}
          </span>
          <span>{formatSets(exercise.type, sets.map((s) => s.set))}</span>
        </span>
        <ChevronIcon />
      </button>
    </li>
  );
}

/** The sets of one exercise with their times; „Edytuj” corrects them all at once and adds new ones. */
export function SetsWindow({
  sessionId,
  done,
  timesKnown,
  onDetails,
  onClose,
}: {
  sessionId: string;
  done: Done;
  timesKnown: boolean;
  /** Goes to the page of the exercise; without it there is no „?”. */
  onDetails?: () => void;
  onClose: () => void;
}) {
  const { exercise, durationSec, sets, addedLater, plannedSets } = done;
  const [changing, setChanging] = useState(false);
  // Left out: there is nothing to show, only something to add.
  const none = sets.length === 0;
  const editing = changing || none;
  const cancel = useRef(onClose);
  const [skipping, setSkipping] = useState(false);
  const [failed, setFailed] = useState(false);

  async function save(typed: TypedSet[]) {
    await changeSets(sessionId, exercise.id, setChanges(sets.map(({ set }) => set), typed));
    if (typed.length === 0) onClose();
    else setChanging(false);
  }

  function skip() {
    setSkipping(false);
    save([]).catch(() => setFailed(true));
  }
  return (
    // While typing, a tap outside does not close it: nothing typed is lost.
    <Dialog label={exercise.name} className="window workouts" tapOutside={!editing} onClose={() => (editing ? cancel.current() : onClose())}>
      <div className="workouts-title">
        <div>
          <h2>{exercise.name}</h2>
          {editing ? <span>{none ? T.finished.addSets : T.finished.correctSets}</span> : timesKnown && durationSec !== null && <span>{T.finished.timeOf(formatDuration(durationSec))}</span>}
        </div>
        {editing && !none && <SkipExercise addedLater={addedLater} onClick={() => setSkipping(true)} />}
        {!editing && (
          <div className="round-buttons">
            {onDetails && (
              <RoundButton label={T.finished.exerciseDetails} onClick={onDetails}>
                <QuestionIcon />
              </RoundButton>
            )}
            <RoundButton label={T.common.close} onClick={onClose}>
              <CrossIcon />
            </RoundButton>
          </div>
        )}
      </div>
      {editing ? (
        <SetsForm
          exercise={exercise}
          sets={none ? Array.from({ length: Math.max(1, plannedSets) }, () => null) : sets.map(({ set }) => set)}
          saved={!none}
          mustHaveOne={none}
          cancelRef={cancel}
          onSave={save}
          onCancel={onClose}
        />
      ) : (
        <>
          <ul className="workout-rows sets">
            {sets.map(({ set, isRecord, durationSec: length, extra }, i) => {
              const facts = [
                ...(timesKnown && set.restBeforeSec !== null ? [T.finished.restOf(formatDuration(set.restBeforeSec))] : []),
                ...(timesKnown && length !== null ? [T.finished.setOf(formatDuration(length))] : []),
                ...(extra ? [T.finished.extra] : []),
              ];
              return (
                <li key={set.id}>
                  <span className="no">
                    {i + 1}
                    {set.side && ` ${T.results.sides[set.side]}`}
                  </span>
                  <span className="what">
                    <span className="name">
                      <b>{formatResult(exercise.type, set)}</b>
                      {isRecord && <span className="record">{T.results.record}</span>}
                    </span>
                    {facts.length > 0 && <span>{facts.join(' · ')}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
          <button className="btn secondary edit-sets" onClick={() => setChanging(true)}>
            {T.common.edit}
          </button>
        </>
      )}
      {failed && (
        <p className="error small" role="alert">
          {T.common.notSavedRetry}
        </p>
      )}
      {skipping && (
        <RemoveFromDay title={addedLater ? T.finished.askRemoveExercise : T.finished.askSkipExercise} confirm={addedLater ? T.common.remove : T.finished.skip} onRemove={skip} onClose={() => setSkipping(false)}>
          {T.finished.setsGone(sets.length)}
          <br />
          <strong>{T.common.noUndo}</strong>
        </RemoveFromDay>
      )}
    </Dialog>
  );
}
