import { formatNumber, setEntryRules, sideOfSet, type Exercise, type PastResult, type Side } from '../../../core';
import { CrossIcon, TrashIcon } from '../../components';

/** What is typed in, before it is checked. */
export interface Row {
  key: number;
  load: string;
  value: string;
}

export const asRow = (r: PastResult | null, key: number): Row => ({
  key,
  load: r?.load == null ? '' : formatNumber(r.load),
  value: r ? String(r.value) : '',
});

/** One set in a line: its number, result and load, in the order sets are written everywhere. */
export function SetRow({
  exercise,
  index,
  side = sideOfSet(exercise, index),
  row,
  saved = false,
  onChange,
  onRemove,
}: {
  exercise: Exercise;
  index: number;
  /** Unless it follows from the place. */
  side?: Side;
  row: Row;
  /** Removing it is a real deletion (the caller asks first), so it has a bin instead of a cross. */
  saved?: boolean;
  onChange: (part: Partial<Row>) => void;
  /** Without it the set cannot be taken off. */
  onRemove?: () => void;
}) {
  const { valueKind, loadOptional } = setEntryRules(exercise);
  const name = `Seria ${index + 1}`;
  return (
    <div className="past-set" role="group" aria-label={side ? `${name}, ${side === 'L' ? 'lewa' : 'prawa'}` : name}>
      <span className="no" aria-hidden="true">
        {index + 1}
        {side && ` ${side}`}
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
      {onRemove && (
        <button className={saved ? 'remove-set bin' : 'remove-set'} aria-label={`Usuń serię ${index + 1}`} onClick={onRemove}>
          {saved ? <TrashIcon /> : <CrossIcon />}
        </button>
      )}
    </div>
  );
}
