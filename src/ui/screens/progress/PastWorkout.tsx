import { useRef, useState } from 'react';
import {
  savePastWorkout,
  sideOfSet,
  usePastWorkoutDraft,
  type PastExercise,
  type PastResult,
  type PastWorkoutDraft,
} from '../../../core';
import { BackLink, ChevronIcon, Dialog } from '../../components';
import { formatSets } from '../../format';
import { useTitle } from '../../title';
import { dayAndMonth } from '../DayHistory';
import { LeaveUnsaved } from '../RemoveFromDay';
import { SetsForm } from './SetsForm';

type Results = Record<string, PastResult[]>;

/** A workout done on a past day, written down now: its results, and the hour if it is remembered. */
export function PastWorkout({ planId, date, onDone }: { planId: string; date: string; onDone: () => void }) {
  const draft = usePastWorkoutDraft(planId, date);
  if (draft === undefined) return null;
  if (draft === null)
    return (
      <>
        <BackLink onClick={onDone} label={dayAndMonth(date)} />
        <p className="muted">Nie znaleziono planu.</p>
      </>
    );
  return <Form draft={draft} date={date} onDone={onDone} />;
}

function Form({ draft, date, onDone }: { draft: PastWorkoutDraft; date: string; onDone: () => void }) {
  const [hour, setHour] = useState('');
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
  const touched = hour !== '' || Object.keys(changed).length > 0;

  async function save() {
    setSaving(true); // a double tap must not add it twice
    setError(null);
    try {
      const results = Object.fromEntries(draft.exercises.map((e) => [e.exercise.id, resultsOf(e)]));
      await savePastWorkout({ planId: draft.planId, date, hour: hour || null, results });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się zapisać');
      setSaving(false);
    }
  }

  function note(e: PastExercise): string {
    const sets = resultsOf(e);
    if (sets.length > 0) return formatSets(e.exercise.type, sets.map((s, i) => ({ ...s, side: sideOfSet(e.exercise, i) })));
    return changed[e.exercise.id] ? 'pominięte' : 'brak wyników';
  }

  return (
    <div className="past-page">
      <BackLink onClick={() => (touched ? setLeaving(true) : onDone())} label={dayAndMonth(date)} />
      <p className="muted intro">
        {filledIn
          ? 'Wpisane są wyniki z poprzedniego razu. Otwórz ćwiczenie, w którym było inaczej.'
          : 'Otwórz ćwiczenie i wpisz jego wyniki. Te bez wyników zapiszą się jako pominięte.'}
      </p>
      <label className={`well-field hour ${hour ? '' : 'empty'}`}>
        <span>Godzina</span>
        <input type="time" value={hour} onChange={(e) => setHour(e.target.value)} />
        <span className="unknown" aria-hidden="true">
          nie pamiętam
        </span>
      </label>
      <h2>Ćwiczenia</h2>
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
        Zapisz trening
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
          Tego, co tu wpisano, nie będzie w&nbsp;historii.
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
      </div>
      <SetsForm
        exercise={exercise}
        // Without any results yet: as many empty rows as the plan has sets.
        sets={results.length > 0 ? results : Array.from({ length: plannedSets }, () => null)}
        skip={{ label: 'Pomiń ćwiczenie', onClick: () => onSave([]) }}
        cancelRef={cancel}
        onSave={(sets) => onSave(sets.map((s) => s.result))}
        onCancel={onClose}
      />
    </Dialog>
  );
}
