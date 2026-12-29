import { useEffect, useRef, useState, type RefObject } from 'react';
import { checkSetEntry, formatNumber, setEntryRules, sideOfSet, type Exercise, type PastResult, type SetLog, type Side } from '../../../core';
import { CrossIcon, TrashIcon } from '../../components';
import { formatResult } from '../../format';
import { LeaveUnsaved, RemoveFromDay } from '../RemoveFromDay';

/** What is typed in, before it is checked. */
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

/** One set in a line: its number, result and load, in the order sets are written everywhere. */
function SetRow({
  exercise,
  index,
  side = sideOfSet(exercise, index),
  row,
  saved = false,
  wrong,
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
  /** The field that cannot be saved. */
  wrong?: 'load' | 'value';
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
          aria-invalid={wrong === 'value' || undefined}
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
          aria-invalid={wrong === 'load' || undefined}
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

/** A set as typed in; `set` = the saved one it corrects. */
export interface TypedSet {
  set?: SetLog;
  result: PastResult;
}

/**
 * All sets of one exercise as fields, in a window. Nothing is saved before "Zapisz", also a set taken
 * off; "Anuluj" brings everything back, and asks first if something was changed.
 */
export function SetsForm({
  exercise,
  sets,
  saved = false,
  mustHaveOne = false,
  skip,
  cancelRef,
  onSave,
  onCancel,
}: {
  exercise: Exercise;
  /** What it starts with; null = an empty row. */
  sets: (PastResult | null)[];
  /** They are sets (SetLog) of a finished workout: taking one off asks first. */
  saved?: boolean;
  /** The last row cannot be taken off. */
  mustHaveOne?: boolean;
  /** Under the sets: the whole exercise at once. */
  skip?: { label: string; onClick: () => void };
  /** For closing the window in another way: the same as "Anuluj". */
  cancelRef: RefObject<() => void>;
  /** Throws when it did not work. */
  onSave: (sets: TypedSet[]) => void | Promise<void>;
  onCancel: () => void;
}) {
  const [start] = useState(() => sets.map((s, i) => ({ row: asRow(s, i), set: saved && s ? (s as SetLog) : undefined })));
  const [rows, setRows] = useState<Row[]>(() => start.map((s) => s.row));
  const [error, setError] = useState<{ text: string; row?: number; field?: 'load' | 'value' } | null>(null);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  /** Key of the saved set to take off. */
  const [asking, setAsking] = useState<number | null>(null);
  const list = useRef<HTMLDivElement>(null);

  const setOf = (key: number) => start[key]?.set;
  const kept = rows.flatMap((r) => setOf(r.key) ?? []);
  // As the core will count it: a set taken off does not move the sides of the others.
  const newFrom = Math.max(-1, ...kept.map((s) => s.idx)) + 1;
  const sideAt = (key: number, i: number): Side | undefined => {
    const set = setOf(key);
    return set ? (set.side ?? sideOfSet(exercise, set.idx)) : sideOfSet(exercise, newFrom + i - kept.length);
  };
  const changed = rows.length !== start.length || rows.some((r, i) => r.key !== i || r.load !== start[i]!.row.load || r.value !== start[i]!.row.value);

  const cancel = () => (changed ? setLeaving(true) : onCancel());
  useEffect(() => {
    cancelRef.current = cancel;
  });
  useEffect(() => {
    if (error?.field) list.current?.querySelector<HTMLInputElement>('[aria-invalid]')?.focus();
  }, [error]);

  function takeOff(key: number) {
    setAsking(null);
    setError(null);
    setRows(rows.filter((r) => r.key !== key));
  }

  async function save() {
    const typed: TypedSet[] = [];
    for (const [i, r] of rows.entries()) {
      const checked = checkSetEntry(exercise, r.load, r.value);
      if (!checked.ok) return setError({ text: `Seria ${i + 1}: ${checked.error}`, row: r.key, field: checked.field });
      typed.push({ set: setOf(r.key), result: checked.result });
    }
    setSaving(true);
    try {
      await onSave(typed);
    } catch {
      setError({ text: 'Nie udało się zapisać. Spróbuj jeszcze raz.' });
      setSaving(false);
    }
  }

  const asked = asking === null ? undefined : setOf(asking);
  return (
    <>
      <div ref={list} className={`past-sets ${mustHaveOne && rows.length === 1 ? 'fixed' : ''} ${exercise.unilateral ? 'sides' : ''}`}>
        {rows.map((r, i) => (
          <SetRow
            key={r.key}
            exercise={exercise}
            index={i}
            side={sideAt(r.key, i)}
            row={r}
            saved={setOf(r.key) !== undefined}
            wrong={error?.row === r.key ? error.field : undefined}
            onChange={(part) => {
              setError(null);
              setRows(rows.map((x) => (x.key === r.key ? { ...x, ...part } : x)));
            }}
            onRemove={mustHaveOne && rows.length === 1 ? undefined : () => (setOf(r.key) ? setAsking(r.key) : takeOff(r.key))}
          />
        ))}
        {rows.length === 0 && <p className="muted small">Bez serii ćwiczenie będzie pominięte.</p>}
      </div>
      <div className="sets-more">
        <button
          className="add-set"
          onClick={() => {
            // The same as the last one: most often only little differs.
            const last = rows.at(-1);
            setRows([...rows, { load: last?.load ?? '', value: last?.value ?? '', key: Math.max(start.length - 1, ...rows.map((r) => r.key)) + 1 }]);
          }}
        >
          + Seria
        </button>
        {skip && (
          <button className="add-set" onClick={skip.onClick}>
            {skip.label}
          </button>
        )}
      </div>
      <div className="window-end">
        {error && (
          <p className="error small" role="alert">
            {error.text}
          </p>
        )}
        <div className="row even">
          <button className="btn secondary cancel" onClick={cancel}>
            Anuluj
          </button>
          <button className="btn" disabled={saving} onClick={() => void save()}>
            Zapisz
          </button>
        </div>
      </div>
      {asked && (
        <RemoveFromDay title={`Usunąć serię ${rows.findIndex((r) => r.key === asking) + 1}?`} onRemove={() => takeOff(asking!)} onClose={() => setAsking(null)}>
          {`Seria ${formatResult(exercise.type, asked)} zniknie z\u00a0tego treningu, gdy zapiszesz zmiany.`}
        </RemoveFromDay>
      )}
      {leaving && (
        <LeaveUnsaved onLeave={onCancel} onClose={() => setLeaving(false)}>
          Zmiany w&nbsp;seriach przepadną.
        </LeaveUnsaved>
      )}
    </>
  );
}
