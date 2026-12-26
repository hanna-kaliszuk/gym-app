import { useState } from 'react';
import { checkSetEntry, formatNumber, parseNumber, roundLoad, setEntryRules, type Exercise, type SetResult } from '../../../core';

function loadLabel(ex: Exercise): string {
  if (ex.type === 'assisted') return 'Wspomaganie (kg)';
  if (ex.type === 'bodyweight' || ex.type === 'time') return 'Obciążenie (kg)';
  return 'Ciężar (kg)';
}

/** Numeric entry for one set: load + reps/seconds, with big ± buttons for one-handed use. */
export function SetEntry({
  exercise,
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  exercise: Exercise;
  initial: SetResult;
  submitLabel: string;
  onSubmit: (r: SetResult) => void;
  onCancel?: () => void;
}) {
  const rules = setEntryRules(exercise);
  const loadOptional = rules.loadOptional;
  const [load, setLoad] = useState(initial.load === null ? '' : formatNumber(initial.load));
  const [value, setValue] = useState(String(initial.value));
  const [error, setError] = useState<string | null>(null);
  const unit = rules.valueKind === 'seconds' ? 'Sekundy' : 'Powtórzenia';
  const step = rules.loadStep;
  const valueStep = rules.valueStep;

  const bump = (raw: string, delta: number, min = 0) => {
    const n = parseNumber(raw) ?? 0;
    return formatNumber(Math.max(min, roundLoad(n + delta)));
  };

  function submit() {
    const checked = checkSetEntry(exercise, load, value);
    if (!checked.ok) return setError(checked.error);
    setError(null);
    onSubmit(checked.result);
  }

  return (
    <div className="entry">
      <label className="field">
        <span>
          {loadLabel(exercise)}
          {exercise.unilateral ? <span className="muted"> · na stronę</span> : null}
        </span>
        <div className="stepper">
          <button type="button" aria-label="mniej" onClick={() => setLoad(bump(load, -step))}>−</button>
          <input inputMode="decimal" value={load} onChange={(e) => setLoad(e.target.value)} placeholder={loadOptional ? '0' : 'kg'} />
          <button type="button" aria-label="więcej" onClick={() => setLoad(bump(load, step))}>+</button>
        </div>
      </label>
      <label className="field">
        <span>
          {unit}
          {exercise.unilateral ? <span className="muted"> · na stronę</span> : null}
        </span>
        <div className="stepper">
          <button type="button" aria-label="mniej" onClick={() => setValue(bump(value, -valueStep))}>−</button>
          <input inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} />
          <button type="button" aria-label="więcej" onClick={() => setValue(bump(value, valueStep))}>+</button>
        </div>
      </label>
      {error && <p className="error small">{error}</p>}
      <button className="btn" onClick={submit}>
        {submitLabel}
      </button>
      {onCancel && (
        <button className="btn secondary" onClick={onCancel}>
          Anuluj
        </button>
      )}
    </div>
  );
}
