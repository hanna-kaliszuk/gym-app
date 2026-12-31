import { useState } from 'react';
import { formatNumber, parseNumber, saveExercise, type Exercise, type ExerciseInput } from '../../../core';
import { Choice, Dialog, TextField } from '../../components';
import { TYPE_LABEL, TYPES } from './ExerciseForm';

/** What one window changes; the two limits go together. */
export type EditedField = 'name' | 'type' | 'unilateral' | 'limits' | 'increment' | 'startLoad';

export const fieldName = ({ type }: Exercise, field: EditedField): string =>
  ({
    name: 'Nazwa ćwiczenia',
    type: 'Typ',
    unilateral: 'Strony',
    limits: type === 'time' ? 'Zakres czasu' : 'Zakres powtórzeń',
    increment: 'Skok',
    startLoad: type === 'assisted' ? 'Wspomaganie na start' : 'Ciężar startowy',
  })[field];

/** One setting of an exercise, saved by itself. */
export function ExerciseFieldWindow({ exercise, field, onClose }: { exercise: Exercise; field: EditedField; onClose: () => void }) {
  const [type, setType] = useState(exercise.type);
  const [unilateral, setUnilateral] = useState(exercise.unilateral);
  const [text, setText] = useState(field === 'name' ? exercise.name : numberOf(exercise, field));
  const [upper, setUpper] = useState(String(exercise.upper));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const seconds = exercise.type === 'time';

  const title = fieldName(exercise, field);

  async function save() {
    const number = parseNumber(text) ?? NaN;
    const { startLoad, ...others } = exercise;
    const input: ExerciseInput = {
      name: others.name,
      type,
      unilateral,
      lower: others.lower,
      upper: others.upper,
      increment: others.increment,
      ...(startLoad === undefined ? {} : { startLoad }),
    };
    if (field === 'name') input.name = text;
    if (field === 'limits') Object.assign(input, { lower: number, upper: parseNumber(upper) ?? NaN });
    if (field === 'increment') input.increment = number;
    if (field === 'startLoad') {
      if (text.trim() === '') delete input.startLoad;
      else input.startLoad = number;
    }
    setSaving(true);
    try {
      const [first] = Object.values((await saveExercise(input, { id: exercise.id })).errors);
      if (first === undefined) return onClose();
      setError(first);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się zapisać');
    }
    setSaving(false);
  }

  const input = (label: string, value: string, onChange: (value: string) => void, unit?: string) => (
    <TextField
      label={label}
      unit={unit}
      inputMode={field === 'name' ? undefined : field === 'limits' ? 'numeric' : 'decimal'}
      placeholder={field === 'startLoad' ? 'opcjonalnie' : undefined}
      value={value}
      onChange={(e) => {
        setError(null);
        onChange(e.target.value);
      }}
      onKeyDown={(e) => e.key === 'Enter' && void save()}
    />
  );

  return (
    // A tap outside does not close it: nothing typed is lost.
    <Dialog label={title} className="window" tapOutside={false} onClose={onClose}>
      <h2>{title}</h2>
      {field === 'type' ? (
        <ul className="list surface-list" role="radiogroup" aria-label="Typ">
          {TYPES.map((t) => (
            <li key={t} className="tap-row" role="none">
              <button role="radio" aria-checked={type === t} onClick={() => setType(t)}>
                <span className="radio-mark" aria-hidden="true" />
                <span className="activity-name">{TYPE_LABEL[t]}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : field === 'unilateral' ? (
        <>
          <Choice
            label="Strony"
            options={[
              { value: 'both', label: 'Obustronne' },
              { value: 'one', label: 'Jednostronne' },
            ]}
            value={unilateral ? 'one' : 'both'}
            onChange={(side) => setUnilateral(side === 'one')}
          />
          <p className="muted form-note">{unilateral ? 'Każda seria to jedna strona.' : 'Każda seria to obie strony.'}</p>
        </>
      ) : field === 'limits' ? (
        <div className="two">
          {input('Dolny limit', text, setText, seconds ? 's' : 'powt.')}
          {input('Górny limit', upper, setUpper, seconds ? 's' : 'powt.')}
        </div>
      ) : (
        input(field === 'name' ? 'Nazwa' : title, text, setText, field === 'name' ? undefined : 'kg')
      )}
      {error && (
        <p className="error small" role="alert">
          {error}
        </p>
      )}
      <div className="row even">
        <button className="btn secondary cancel" onClick={onClose}>
          Anuluj
        </button>
        <button className="btn" disabled={saving} onClick={() => void save()}>
          Zapisz
        </button>
      </div>
    </Dialog>
  );
}

function numberOf(exercise: Exercise, field: EditedField): string {
  const value = field === 'startLoad' ? exercise.startLoad : field === 'increment' ? exercise.increment : exercise.lower;
  return value === undefined ? '' : formatNumber(value);
}
