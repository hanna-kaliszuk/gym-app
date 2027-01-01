import { useState } from 'react';
import { errorText, formatNumber, parseNumber, saveExercise, type Exercise, type ExerciseInput } from '../../../core';
import { Choice, Dialog, TextField } from '../../components';
import { TYPE_LABEL, TYPES } from './ExerciseForm';
import { T } from '../../texts';

/** What one window changes; the two limits go together. */
export type EditedField = 'name' | 'type' | 'unilateral' | 'limits' | 'increment' | 'startLoad';

export const fieldName = ({ type }: Exercise, field: EditedField): string =>
  ({
    name: T.exercise.fullName,
    type: T.exercise.type,
    unilateral: T.exercise.sides,
    limits: type === 'time' ? T.exercise.timeRange : T.exercise.repsRange,
    increment: T.exercise.increment,
    startLoad: type === 'assisted' ? T.exercise.startAssistance : T.exercise.startLoad,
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
      setError(errorText(e, T.common.notSaved));
    }
    setSaving(false);
  }

  const input = (label: string, value: string, onChange: (value: string) => void, unit?: string) => (
    <TextField
      label={label}
      unit={unit}
      inputMode={field === 'name' ? undefined : field === 'limits' ? 'numeric' : 'decimal'}
      placeholder={field === 'startLoad' ? T.common.optional : undefined}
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
        <ul className="list surface-list" role="radiogroup" aria-label={T.exercise.type}>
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
            label={T.exercise.sides}
            options={[
              { value: 'both', label: T.exercise.bothSides },
              { value: 'one', label: T.exercise.oneSided },
            ]}
            value={unilateral ? 'one' : 'both'}
            onChange={(side) => setUnilateral(side === 'one')}
          />
          <p className="muted form-note">{unilateral ? T.exercise.setIsOneSide : T.exercise.setIsBothSides}</p>
        </>
      ) : field === 'limits' ? (
        <div className="two">
          {input(T.exercise.lower, text, setText, seconds ? T.units.seconds : T.units.reps)}
          {input(T.exercise.upper, upper, setUpper, seconds ? T.units.seconds : T.units.reps)}
        </div>
      ) : (
        input(field === 'name' ? T.common.name : title, text, setText, field === 'name' ? undefined : T.units.kg)
      )}
      {error && (
        <p className="error small" role="alert">
          {error}
        </p>
      )}
      <div className="row even">
        <button className="btn secondary cancel" onClick={onClose}>
          {T.common.cancel}
        </button>
        <button className="btn" disabled={saving} onClick={() => void save()}>
          {T.common.save}
        </button>
      </div>
    </Dialog>
  );
}

function numberOf(exercise: Exercise, field: EditedField): string {
  const value = field === 'startLoad' ? exercise.startLoad : field === 'increment' ? exercise.increment : exercise.lower;
  return value === undefined ? '' : formatNumber(value);
}
