import type { KeyboardEvent } from 'react';
import { formatNumber, parseNumber, setEntryRules, stepLoad, type Exercise } from '../../../core';
import { T } from '../../texts';

export function loadLabel(ex: Exercise): string {
  if (ex.type === 'assisted') return T.workout.assistance;
  return setEntryRules(ex).loadOptional ? T.workout.load : T.workout.weight;
}

/** The load as text for a field: "42,5", or empty while it is not known. */
export const loadText = (load: number | null): string => (load === null ? '' : formatNumber(load));

export const onEnter = (action?: () => void) => (e: KeyboardEvent) => {
  if (e.key === 'Enter') action?.();
};

/**
 * The load in a sunken field, its unit right after the number, with round − and + (one step of the
 * exercise each). A tap anywhere in the field opens the keyboard. `between`: the field stands
 * between the two buttons, otherwise before them.
 */
export function LoadField({
  exercise,
  value,
  onChange,
  onSubmit,
  invalid = false,
  between = false,
}: {
  exercise: Exercise;
  value: string;
  onChange: (text: string) => void;
  onSubmit?: () => void;
  invalid?: boolean;
  between?: boolean;
}) {
  const { loadStep, loadOptional } = setEntryRules(exercise);
  const label = loadLabel(exercise);
  const placeholder = loadOptional ? '0' : '';
  const bump = (step: number) => onChange(formatNumber(stepLoad(parseNumber(value), step)));
  const less = (
    <button type="button" className="round" aria-label={T.workout.decrease(label.toLowerCase())} onClick={() => bump(-loadStep)}>
      −
    </button>
  );
  return (
    <div className="load-field" role="group" aria-label={label}>
      {between && less}
      <label className="load-box">
        <span className="load-value">
          {/* The same text, unseen: it makes the input as wide as what is in it. */}
          <span aria-hidden="true">{value || placeholder}</span>
          <input
            aria-label={T.workout.inKg(label)}
            aria-invalid={invalid}
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={onEnter(onSubmit)}
            placeholder={placeholder}
          />
        </span>
        <span className="load-unit" aria-hidden="true">
          {T.units.bigKg}
        </span>
      </label>
      {!between && less}
      <button type="button" className="round" aria-label={T.workout.increase(label.toLowerCase())} onClick={() => bump(loadStep)}>
        +
      </button>
    </div>
  );
}
