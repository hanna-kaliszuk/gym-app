import { useState } from 'react';
import {
  checkSetEntry,
  formatNumber,
  savePastWorkout,
  setEntryRules,
  sideOfSet,
  usePastWorkoutDraft,
  type Exercise,
  type PastExercise,
  type PastResult,
  type PastWorkoutDraft,
} from '../../../core';
import { BackLink, ChevronIcon, CrossIcon, Dialog } from '../../components';
import { formatSets } from '../../format';
import { useTitle } from '../../title';
import { dayAndMonth } from '../DayHistory';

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
        <Dialog label="Wyjść bez zapisywania?" className="window" role="alertdialog" onClose={() => setLeaving(false)}>
          <h2>Wyjść bez zapisywania?</h2>
          <p className="muted">Tego, co tu wpisano, nie będzie w&nbsp;historii.</p>
          <div className="row even">
            <button className="btn" onClick={() => setLeaving(false)}>
              Zostań
            </button>
            <button className="btn secondary neutral" onClick={onDone}>
              Wyjdź
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

interface Row {
  key: number;
  load: string;
  value: string;
}

const asRow = (r: PastResult | null, key: number): Row => ({
  key,
  load: r?.load == null ? '' : formatNumber(r.load),
  value: r ? String(r.value) : '',
});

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
  // Without any results yet: as many empty rows as the plan has sets.
  const [rows, setRows] = useState<Row[]>(() =>
    (results.length > 0 ? results : Array.from({ length: plannedSets }, () => null)).map(asRow),
  );
  const [error, setError] = useState<string | null>(null);

  function change(key: number, part: Partial<Row>) {
    setError(null);
    setRows(rows.map((r) => (r.key === key ? { ...r, ...part } : r)));
  }

  /** The same as the last one: most often only little differs. */
  function add() {
    const last = rows.at(-1);
    setRows([...rows, { load: last?.load ?? '', value: last?.value ?? '', key: Math.max(-1, ...rows.map((r) => r.key)) + 1 }]);
  }

  function save() {
    const sets: PastResult[] = [];
    for (const [i, r] of rows.entries()) {
      const checked = checkSetEntry(exercise, r.load, r.value);
      if (!checked.ok) return setError(`Seria ${i + 1}: ${checked.error}`);
      sets.push(checked.result);
    }
    onSave(sets);
  }

  return (
    // A tap outside does not close it: nothing typed is lost.
    <Dialog label={exercise.name} className="window" tapOutside={false} onClose={onClose}>
      <h2>{exercise.name}</h2>
      <div className={`past-sets ${exercise.unilateral ? 'sides' : ''}`}>
        {rows.map((r, i) => (
          <SetRow
            key={r.key}
            exercise={exercise}
            index={i}
            row={r}
            onChange={(part) => change(r.key, part)}
            onRemove={() => {
              setError(null);
              setRows(rows.filter((x) => x.key !== r.key));
            }}
          />
        ))}
      </div>
      <button className="add-set" onClick={add}>
        + Seria
      </button>
      {error && (
        <p className="error small hint" role="alert">
          {error}
        </p>
      )}
      <div className="row even">
        <button className="btn secondary cancel" onClick={onClose}>
          Anuluj
        </button>
        <button className="btn" onClick={save}>
          Zapisz
        </button>
      </div>
      <button className="btn quiet" onClick={() => onSave([])}>
        Pomiń ćwiczenie
      </button>
    </Dialog>
  );
}

function SetRow({
  exercise,
  index,
  row,
  onChange,
  onRemove,
}: {
  exercise: Exercise;
  index: number;
  row: Row;
  onChange: (part: Partial<Row>) => void;
  onRemove: () => void;
}) {
  const { valueKind, loadOptional } = setEntryRules(exercise);
  const name = `Seria ${index + 1}`;
  const side = sideOfSet(exercise, index);
  return (
    <div className="past-set" role="group" aria-label={side ? `${name}, ${side === 'L' ? 'lewa' : 'prawa'}` : name}>
      <span className="no" aria-hidden="true">
        {index + 1}
        {side && ` ${side}`}
      </span>
      <span className="well-field">
        <input
          inputMode="decimal"
          aria-label={exercise.type === 'assisted' ? 'Wspomaganie (kg)' : 'Ciężar (kg)'}
          placeholder={loadOptional ? '0' : undefined}
          value={row.load}
          onChange={(e) => onChange({ load: e.target.value })}
        />
        <span className="unit">kg</span>
      </span>
      <span className="well-field">
        <input
          inputMode="numeric"
          aria-label={valueKind === 'seconds' ? 'Sekundy' : 'Powtórzenia'}
          value={row.value}
          onChange={(e) => onChange({ value: e.target.value })}
        />
        <span className="unit">{valueKind === 'seconds' ? 's' : 'powt.'}</span>
      </span>
      <button className="remove-set" aria-label={`Usuń serię ${index + 1}`} onClick={onRemove}>
        <CrossIcon />
      </button>
    </div>
  );
}
