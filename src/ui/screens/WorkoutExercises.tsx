import { useRef, useState } from 'react';
import { changeSets, formatDuration, plural, type WorkoutSummaryView } from '../../core';
import { ChevronIcon, CrossIcon, Dialog, PlusIcon, QuestionIcon } from '../components';
import { formatResult, formatSets } from '../format';
import { RoundButton } from './DayHistory';
import { SetsForm, SkipExercise, type TypedSet } from './progress/SetsForm';
import { RemoveFromDay } from './RemoveFromDay';

/* The exercises of a finished workout: the same on its summary and in „Historia treningu”. */

/** One exercise of a finished workout. */
export type Done = WorkoutSummaryView['exercises'][number];

/** An exercise with its results; a tap opens its sets. Without `records` there is no mark of a record. */
export function ExerciseRow({ done: { exercise, skipped, sets }, records = true, onOpen }: { done: Done; records?: boolean; onOpen: () => void }) {
  if (sets.length === 0)
    return (
      <li className="left-out">
        <button aria-label={`${exercise.name}, ${skipped ? 'pominięte' : 'bez serii'}: dodaj serie`} onClick={onOpen}>
          <span className="what">
            <b>{exercise.name}</b>
            <span>{skipped ? 'pominięte' : 'bez serii'}</span>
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
            {records && sets.some((s) => s.isRecord) && <span className="record">rekord</span>}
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
    await changeSets(sessionId, exercise.id, {
      removed: sets.filter(({ set }) => !typed.some((t) => t.set?.id === set.id)).map(({ set }) => set.id),
      corrected: typed.flatMap(({ set, result }) => (set && (set.load !== result.load || set.value !== result.value) ? { setId: set.id, result } : [])),
      added: typed.flatMap(({ set, result }) => (set ? [] : result)),
    });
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
          {editing ? <span>{none ? 'Dodaj serie' : 'Popraw serie'}</span> : timesKnown && durationSec !== null && <span>czas {formatDuration(durationSec)}</span>}
        </div>
        {editing && !none && <SkipExercise addedLater={addedLater} onClick={() => setSkipping(true)} />}
        {!editing && (
          <div className="round-buttons">
            {onDetails && (
              <RoundButton label="Szczegóły ćwiczenia" onClick={onDetails}>
                <QuestionIcon />
              </RoundButton>
            )}
            <RoundButton label="Zamknij" onClick={onClose}>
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
                ...(timesKnown && set.restBeforeSec !== null ? [`przerwa ${formatDuration(set.restBeforeSec)}`] : []),
                ...(timesKnown && length !== null ? [`seria ${formatDuration(length)}`] : []),
                ...(extra ? ['dodatkowa'] : []),
              ];
              return (
                <li key={set.id}>
                  <span className="no">
                    {i + 1}
                    {set.side && ` ${set.side}`}
                  </span>
                  <span className="what">
                    <span className="name">
                      <b>{formatResult(exercise.type, set)}</b>
                      {isRecord && <span className="record">rekord</span>}
                    </span>
                    {facts.length > 0 && <span>{facts.join(' · ')}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
          <button className="btn secondary edit-sets" onClick={() => setChanging(true)}>
            Edytuj
          </button>
        </>
      )}
      {failed && (
        <p className="error small" role="alert">
          Nie udało się zapisać. Spróbuj jeszcze raz.
        </p>
      )}
      {skipping && (
        <RemoveFromDay title={addedLater ? 'Usunąć ćwiczenie z\u00a0treningu?' : 'Pominąć ćwiczenie?'} confirm={addedLater ? 'Usuń' : 'Pomiń'} onRemove={skip} onClose={() => setSkipping(false)}>
          {`Z\u00a0tego treningu ${plural(sets.length, 'zniknie', 'znikną', 'zniknie')} ${sets.length}\u00a0${plural(sets.length, 'seria', 'serie', 'serii')}.`}
          <br />
          <strong>Tej operacji nie da się cofnąć!</strong>
        </RemoveFromDay>
      )}
    </Dialog>
  );
}
