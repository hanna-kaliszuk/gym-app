import { useRef, useState } from 'react';
import {
  errorText,
  savePastWorkout,
  sideOfSet,
  usePastWorkoutDraft,
  type PastExercise,
  type PastResult,
  type PastWorkoutDraft,
} from '../../../core';
import { BackLink, ChevronIcon, Dialog, TextField } from '../../components';
import { formatSets } from '../../format';
import { useTitle } from '../../title';
import { dayAndMonth } from '../DayHistory';
import { LeaveUnsaved } from '../RemoveFromDay';
import { SetsForm, SkipExercise } from './SetsForm';
import { T } from '../../texts';

type Results = Record<string, PastResult[]>;

/** A workout done on a past day, written down now: its results, and how long it took if it is remembered. */
export function PastWorkout({ planId, date, onDone }: { planId: string; date: string; onDone: () => void }) {
  const draft = usePastWorkoutDraft(planId, date);
  if (draft === undefined) return null;
  if (draft === null)
    return (
      <>
        <BackLink onClick={onDone} label={dayAndMonth(date)} />
        <p className="muted">{T.finished.planNotFound}</p>
      </>
    );
  return <Form draft={draft} date={date} onDone={onDone} />;
}

function Form({ draft, date, onDone }: { draft: PastWorkoutDraft; date: string; onDone: () => void }) {
  const [length, setLength] = useState('');
  // Only what was changed; the rest is from the time before.
  const [changed, setChanged] = useState<Results>({});
  const [open, setOpen] = useState<PastExercise | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useTitle(draft.planName);

  const resultsOf = (e: PastExercise): PastResult[] => changed[e.exercise.id] ?? e.sets;
  const filledIn = draft.exercises.some((e) => e.sets.length > 0);
  const nothing = draft.exercises.every((e) => resultsOf(e).length === 0);
  const touched = length !== '' || Object.keys(changed).length > 0;

  async function save() {
    setSaving(true); // a double tap must not add it twice
    setError(null);
    try {
      const results = Object.fromEntries(draft.exercises.map((e) => [e.exercise.id, resultsOf(e)]));
      await savePastWorkout({ planId: draft.planId, date, minutes: length.trim() === '' ? null : Number(length), results });
      onDone();
    } catch (e) {
      setError(errorText(e, T.common.notSaved));
      setSaving(false);
    }
  }

  function note(e: PastExercise): string {
    const sets = resultsOf(e);
    if (sets.length > 0) return formatSets(e.exercise.type, sets.map((s, i) => ({ ...s, side: sideOfSet(e.exercise, i) })));
    return changed[e.exercise.id] ? T.finished.skipped : T.finished.noResults;
  }

  return (
    <div className="past-page">
      <BackLink onClick={() => (touched ? setLeaving(true) : onDone())} label={dayAndMonth(date)} />
      <p className="muted intro">
        {filledIn
          ? T.finished.filledIn
          : T.finished.fillIn}
      </p>
      <div className="length-form">
        <TextField label={T.finished.length} unit={T.units.min} inputMode="numeric" placeholder={T.workout.noLoad} value={length} onChange={(e) => setLength(e.target.value)} />
      </div>
      <h2>{T.finished.exercises}</h2>
      <ul className="day-rows">
        {draft.exercises.map((e) => (
          <li key={e.exercise.id}>
            <button className="day-row" onClick={() => setOpen(e)}>
              <span className="what">
                <b>{e.exercise.name}</b>
                <span>{note(e)}</span>
              </span>
              <ChevronIcon />
            </button>
          </li>
        ))}
      </ul>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="btn action" disabled={saving || nothing} onClick={() => void save()}>
        {T.finished.save}
      </button>

      {open && (
        <SetsWindow
          item={open}
          results={resultsOf(open)}
          onSave={(sets) => {
            setChanged({ ...changed, [open.exercise.id]: sets });
            setOpen(null);
          }}
          onClose={() => setOpen(null)}
        />
      )}
      {leaving && (
        <LeaveUnsaved onLeave={onDone} onClose={() => setLeaving(false)}>
          {T.finished.typedLost}
        </LeaveUnsaved>
      )}
    </div>
  );
}

/** The sets of one exercise: the load and the result of each. */
function SetsWindow({
  item: { exercise, plannedSets },
  results,
  onSave,
  onClose,
}: {
  item: PastExercise;
  results: PastResult[];
  onSave: (sets: PastResult[]) => void;
  onClose: () => void;
}) {
  const cancel = useRef(onClose);
  return (
    // A tap outside does not close it: nothing typed is lost.
    <Dialog label={exercise.name} className="window workouts" tapOutside={false} onClose={() => cancel.current()}>
      <div className="workouts-title">
        <h2>{exercise.name}</h2>
        <SkipExercise onClick={() => onSave([])} />
      </div>
      <SetsForm
        exercise={exercise}
        // Without any results yet: as many empty rows as the plan has sets.
        sets={results.length > 0 ? results : Array.from({ length: plannedSets }, () => null)}
        cancelRef={cancel}
        onSave={(sets) => onSave(sets.map((s) => s.result))}
        onCancel={onClose}
      />
    </Dialog>
  );
}
