import { useEffect, useRef, useState, type RefObject } from 'react';
import { checkSetEntry, formatNumber, setEntryRules, sidesOfSets, type Exercise, type PastResult, type SetLog, type Side, type TypedSet } from '../../../core';
import { CrossIcon, SkipIcon } from '../../components';
import { formatResult } from '../../format';
import { LeaveUnsaved, RemoveFromDay } from '../RemoveFromDay';
import { T } from '../../texts';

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
  side,
  row,
  wrong,
  onChange,
  onRemove,
}: {
  exercise: Exercise;
  index: number;
  /** Only in one-sided exercises. */
  side: Side | undefined;
  row: Row;
  /** The field that cannot be saved. */
  wrong?: 'load' | 'value';
  onChange: (part: Partial<Row>) => void;
  /** Without it the set cannot be taken off. */
  onRemove?: () => void;
}) {
  const { valueKind, loadOptional } = setEntryRules(exercise);
  const name = T.finished.setNumber(index + 1);
  return (
    <div className="past-set" role="group" aria-label={side ? (side === 'L' ? T.finished.left(name) : T.finished.right(name)) : name}>
      <span className="no" aria-hidden="true">
        {index + 1}
        {side && ` ${T.results.sides[side]}`}
      </span>
      <span className="well-field">
        <input
          inputMode="numeric"
          aria-label={valueKind === 'seconds' ? T.workout.seconds : T.workout.reps}
          aria-invalid={wrong === 'value' || undefined}
          value={row.value}
          onChange={(e) => onChange({ value: e.target.value })}
        />
        <span className="unit">{valueKind === 'seconds' ? T.units.seconds : T.units.reps}</span>
      </span>
      <span className="well-field">
        <input
          inputMode="decimal"
          aria-label={exercise.type === 'assisted' ? T.finished.assistanceKg : T.finished.weightKg}
          placeholder={loadOptional ? '0' : undefined}
          aria-invalid={wrong === 'load' || undefined}
          value={row.load}
          onChange={(e) => onChange({ load: e.target.value })}
        />
        <span className="unit">{T.units.kg}</span>
      </span>
      {onRemove && (
        <button className="remove-set" aria-label={T.finished.removeSet(index + 1)} onClick={onRemove}>
          <CrossIcon />
        </button>
      )}
    </div>
  );
}

/** In the corner of the window with the sets: the whole exercise at once. */
export function SkipExercise({ addedLater = false, onClick }: { addedLater?: boolean; onClick: () => void }) {
  return (
    <button className="skip-exercise" aria-label={addedLater ? T.finished.takeOut : T.finished.skipExercise} onClick={onClick}>
      {addedLater ? T.common.remove : T.finished.skip}
      {!addedLater && <SkipIcon />}
    </button>
  );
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
  const sides = sidesOfSets(exercise, rows.map((r) => setOf(r.key)));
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
      if (!checked.ok) return setError({ text: T.finished.setSaysWrong(i + 1, checked.error), row: r.key, field: checked.field });
      typed.push({ set: setOf(r.key), result: checked.result });
    }
    setSaving(true);
    try {
      await onSave(typed);
    } catch {
      setError({ text: T.common.notSavedRetry });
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
            side={sides[i]}
            row={r}
            wrong={error?.row === r.key ? error.field : undefined}
            onChange={(part) => {
              setError(null);
              setRows(rows.map((x) => (x.key === r.key ? { ...x, ...part } : x)));
            }}
            onRemove={mustHaveOne && rows.length === 1 ? undefined : () => (setOf(r.key) ? setAsking(r.key) : takeOff(r.key))}
          />
        ))}
        {rows.length === 0 && <p className="muted small">{T.finished.noSetsMeansSkipped}</p>}
      </div>
      <button
        className="add-set"
        onClick={() => {
          // The same as the last one: most often only little differs.
          const last = rows.at(-1);
          setRows([...rows, { load: last?.load ?? '', value: last?.value ?? '', key: Math.max(start.length - 1, ...rows.map((r) => r.key)) + 1 }]);
        }}
      >
        {T.finished.addSet}
      </button>
      <div className="window-end">
        {error && (
          <p className="error small" role="alert">
            {error.text}
          </p>
        )}
        <div className="row even">
          <button className="btn secondary cancel" onClick={cancel}>
            {T.common.cancel}
          </button>
          <button className="btn" disabled={saving} onClick={() => void save()}>
            {T.common.save}
          </button>
        </div>
      </div>
      {asked && (
        <RemoveFromDay title={T.finished.askRemoveSet(rows.findIndex((r) => r.key === asking) + 1)} onRemove={() => takeOff(asking!)} onClose={() => setAsking(null)}>
          {T.finished.setGone(formatResult(exercise.type, asked))}
        </RemoveFromDay>
      )}
      {leaving && (
        <LeaveUnsaved onLeave={onCancel} onClose={() => setLeaving(false)}>
          {T.finished.setsLost}
        </LeaveUnsaved>
      )}
    </>
  );
}
