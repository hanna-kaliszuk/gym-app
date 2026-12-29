import { formatNumber, setEntryRules, sideOfSet, type Exercise, type PastResult } from '../../../core';
import { CrossIcon } from '../../components';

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

/** One set in a line: its number, load and result. */
export function SetRow({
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
  /** Without it the set cannot be taken off. */
  onRemove?: () => void;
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
      {onRemove && (
        <button className="remove-set" aria-label={`Usuń serię ${index + 1}`} onClick={onRemove}>
          <CrossIcon />
        </button>
      )}
    </div>
  );
}
