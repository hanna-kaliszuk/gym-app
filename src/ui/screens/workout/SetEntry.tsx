import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { checkSetEntry, formatNumber, parseNumber, roundLoad, setEntryRules, type Exercise, type SetResult } from '../../../core';
import { Dialog, PencilIcon, useSettled } from '../../components';
import { valueChoices } from '../../valueChoices';

export function loadLabel(ex: Exercise): string {
  if (ex.type === 'assisted') return 'Wspomaganie';
  return setEntryRules(ex).loadOptional ? 'Obciążenie' : 'Ciężar';
}

/** The load as text for a field: "42,5", or empty while it is not known. */
export const loadText = (load: number | null): string => (load === null ? '' : formatNumber(load));

export const onEnter = (action?: () => void) => (e: KeyboardEvent) => {
  if (e.key === 'Enter') action?.();
};

/** Load with big − / + buttons, one exercise increment each; tapping the number opens the keyboard. */
export function LoadStepper({
  exercise,
  label,
  aside,
  value,
  onChange,
  onSubmit,
  invalid = false,
}: {
  exercise: Exercise;
  label: string;
  /** At the other end of the label's line. */
  aside?: ReactNode;
  value: string;
  onChange: (text: string) => void;
  onSubmit?: () => void;
  invalid?: boolean;
}) {
  const { loadStep, loadOptional } = setEntryRules(exercise);
  const bump = (delta: number) => onChange(formatNumber(Math.max(0, roundLoad((parseNumber(value) ?? 0) + delta))));
  return (
    <div className="field" role="group" aria-label={label}>
      <span className="entry-line">
        <span>
          {label}
          {exercise.unilateral ? <span className="muted"> · na stronę</span> : null}
        </span>
        {aside}
      </span>
      <div className="stepper">
        <button type="button" aria-label="zmniejsz" onClick={() => bump(-loadStep)}>−</button>
        <span className="with-unit">
          <input
            aria-label={`${label} (kg)`}
            aria-invalid={invalid}
            inputMode="decimal"
            enterKeyHint="done"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={onEnter(onSubmit)}
            placeholder={loadOptional ? '0' : undefined}
          />
          <span aria-hidden="true">kg</span>
        </span>
        <button type="button" aria-label="zwiększ" onClick={() => bump(loadStep)}>+</button>
      </div>
    </div>
  );
}

/**
 * A row of numbers: one tap picks the result. The picked one is a text field, so tapping it again
 * opens the keyboard for anything outside the row. More than five are swiped sideways, starting
 * with the target in the middle; the row never moves by itself later, so a number cannot slide
 * away from under the finger.
 */
function ValueRow({
  label,
  aside,
  unilateral,
  numbers,
  start,
  value,
  onChange,
  onSubmit,
  invalid,
}: {
  label: string;
  /** At the other end of the label's line. */
  aside?: ReactNode;
  unilateral: boolean;
  numbers: number[];
  /** The one picked until another is tapped (the target). */
  start: number;
  value: string;
  onChange: (text: string) => void;
  onSubmit: () => void;
  invalid: boolean;
}) {
  const [tapped, setTapped] = useState<number | null>(null);
  const picked = tapped ?? Math.max(0, numbers.indexOf(start));
  const row = useRef<HTMLDivElement>(null);
  // As soon as the row has a size (inside a window it has none until the window opens), and when
  // a new load moves the target, unless a number was already tapped.
  useEffect(() => {
    if (tapped !== null) return;
    const el = row.current!;
    const ro = new ResizeObserver(() => {
      const cell = el.querySelector('input');
      if (!cell || el.clientWidth === 0) return;
      const [r, c] = [el.getBoundingClientRect(), cell.getBoundingClientRect()];
      el.scrollLeft += c.left + c.width / 2 - (r.left + r.width / 2);
      ro.disconnect();
    });
    ro.observe(el);
    return () => ro.disconnect();
    // Not on `tapped`: a tap must not move the row.
  }, [start]);
  return (
    <div className="field" role="group" aria-label={label}>
      <span className="entry-line">
        <span>
          {label}
          {unilateral ? <span className="muted"> · na stronę</span> : null}
        </span>
        {aside}
      </span>
      <div className={`value-row ${numbers.length > 5 ? 'swipe' : ''}`} ref={row}>
        {numbers.map((number, i) => {
          const n = String(number);
          return i === picked ? (
            <input
              key={i}
              aria-label={label}
              aria-invalid={invalid}
              inputMode="numeric"
              enterKeyHint="done"
              value={value}
              onChange={(e) => {
                setTapped(i);
                onChange(e.target.value);
              }}
              onKeyDown={onEnter(onSubmit)}
            />
          ) : (
            <button
              key={i}
              type="button"
              onClick={() => {
                setTapped(i);
                onChange(n);
              }}
            >
              {n}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Entry of one set: load + reps/seconds. `boxes`: for a set just done. Load and result are two
 * boxes; the load was set before the set, so it is only text with a pencil.
 */
export function SetEntry({
  exercise,
  initial,
  suggested = initial.value,
  onLoadChange,
  measured,
  last,
  boxes = false,
  submitLabel,
  onSubmit,
  cancelLabel = 'Anuluj',
  onCancel,
}: {
  exercise: Exercise;
  initial: SetResult;
  /** Result picked until the user picks one: the target, which follows the load. */
  suggested?: number;
  onLoadChange?: (load: number | null) => void;
  /** `initial.value` is already the result (from the clock): shown, not entered. */
  measured?: boolean;
  /** The result of the same set last time, as text. */
  last?: string;
  boxes?: boolean;
  submitLabel: string;
  onSubmit: (r: SetResult) => void;
  cancelLabel?: string;
  onCancel: () => void;
}) {
  const rules = setEntryRules(exercise);
  const [load, setLoad] = useState(loadText(initial.load));
  const [loadOpen, setLoadOpen] = useState(!boxes || initial.load === null);
  const [entered, setEntered] = useState<string | null>(null);
  const value = entered ?? String(measured ? initial.value : suggested);
  // Fixed for this set: the row must not change while a result is being entered.
  const [numbers] = useState(() => valueChoices(exercise, initial.value, rules.valueStep));
  // What is wrong and in which field; the popup says it once, the field stays marked until changed.
  const [error, setError] = useState<{ field: 'load' | 'value'; text: string } | null>(null);
  const [popup, setPopup] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const settled = useSettled();

  function submit() {
    const checked = checkSetEntry(exercise, load, value);
    if (!checked.ok) {
      const loadOk = checkSetEntry(exercise, load, '1').ok;
      setError({ field: loadOk ? 'value' : 'load', text: checked.error });
      if (!loadOk) setLoadOpen(true);
      setPopup(true);
      return;
    }
    setError(null);
    onSubmit(checked.result);
  }

  function closePopup() {
    // Close first: nothing behind an open window can take focus. Focusing within the tap itself
    // is what lets iOS open the keyboard.
    box.current?.querySelector('dialog')?.close();
    setPopup(false);
    box.current?.querySelector<HTMLInputElement>('input[aria-invalid="true"]')?.focus();
  }

  const part = boxes ? 'box' : undefined;
  const lastTime = last && (
    <span className="last-time">
      Ostatnio: <strong>{last}</strong>
    </span>
  );
  // In the label's line, so that nothing moves.
  const problem = (field: 'load' | 'value') => error?.field === field && <span className="error small">{error.text}</span>;
  const noLoad = rules.loadOptional && !parseNumber(load);

  return (
    <div className="entry" ref={box}>
      <div className={part}>
        {loadOpen ? (
          <LoadStepper
            exercise={exercise}
            label={loadLabel(exercise)}
            aside={problem('load')}
            value={load}
            onChange={(text) => {
              setLoad(text);
              onLoadChange?.(parseNumber(text));
              setError(null);
            }}
            onSubmit={submit}
            invalid={error?.field === 'load'}
          />
        ) : (
          <div className="entry-line load-line">
            <span>
              {loadLabel(exercise)}: {noLoad ? <span className="muted">brak</span> : <strong>{load} kg</strong>}
            </span>
            <button
              type="button"
              className="link"
              aria-label={`${noLoad ? 'Dodaj' : 'Zmień'} ${loadLabel(exercise).toLowerCase()}`}
              onClick={() => setLoadOpen(true)}
            >
              <PencilIcon />
            </button>
          </div>
        )}
      </div>
      <div className={part}>
        {measured ? (
          <div className="entry-line">
            <span>
              Czas serii: <strong>{initial.value} s</strong>
            </span>
            {lastTime}
          </div>
        ) : (
          <ValueRow
            label={rules.valueKind === 'seconds' ? 'Sekundy' : 'Powtórzenia'}
            aside={problem('value') || lastTime}
            unilateral={exercise.unilateral && !boxes}
            numbers={numbers}
            start={suggested}
            value={value}
            onChange={(text) => {
              setEntered(text);
              setError(null);
            }}
            onSubmit={submit}
            invalid={error?.field === 'value'}
          />
        )}
      </div>
      {error && popup && (
        <Dialog label={error.text} className="popup" role="alertdialog" onClose={closePopup}>
          <h2>{error.text}</h2>
          <p>Seria nie jest jeszcze zapisana.</p>
          <button className="btn" onClick={closePopup}>
            Uzupełnij
          </button>
        </Dialog>
      )}
      <div className={boxes ? 'main-row' : undefined}>
        <button className="btn" disabled={!settled} onClick={submit}>
          {submitLabel}
        </button>
        <button className="btn secondary" onClick={onCancel}>
          {cancelLabel}
        </button>
      </div>
    </div>
  );
}
