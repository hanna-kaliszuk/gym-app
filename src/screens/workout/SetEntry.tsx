import { useState } from 'react';
import type { Exercise } from '../../db/types';
import { formatNumber, parseNumber, roundLoad } from '../../domain/numbers';

export interface SetResult {
  load: number | null;
  value: number;
}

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
  const loadOptional = exercise.type === 'bodyweight' || exercise.type === 'time';
  const [load, setLoad] = useState(initial.load === null ? '' : formatNumber(initial.load));
  const [value, setValue] = useState(String(initial.value));
  const [error, setError] = useState<string | null>(null);
  const unit = exercise.type === 'time' ? 'Sekundy' : 'Powtórzenia';
  const step = exercise.increment || 1;
  const valueStep = exercise.type === 'time' ? 5 : 1;

  const bump = (raw: string, delta: number, min = 0) => {
    const n = parseNumber(raw) ?? 0;
    return formatNumber(Math.max(min, roundLoad(n + delta)));
  };

  function submit() {
    const v = parseNumber(value);
    const l = load.trim() === '' ? (loadOptional ? 0 : null) : parseNumber(load);
    if (l === null || l < 0) return setError('Wpisz ciężar');
    if (v === null || v < 0 || !Number.isInteger(v)) return setError(`Wpisz ${unit.toLowerCase()} (liczba całkowita)`);
    setError(null);
    onSubmit({ load: l, value: v });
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
