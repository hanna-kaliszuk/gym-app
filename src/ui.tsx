import { useEffect, useState, type ReactNode } from 'react';
import type { Weekday } from './db/types';
import { WEEKDAY_NAMES } from './domain/dates';

/**
 * Local copy of a stored value that updates immediately on input and re-syncs when the stored
 * value changes. Keeps controls responsive and makes rapid taps add up (each tap starts from
 * the value shown, not from the last value that reached the database).
 */
export function useOptimistic<T>(stored: T): [T, (v: T) => void] {
  const [v, setV] = useState(stored);
  useEffect(() => setV(stored), [stored]);
  return [v, setV];
}

export const WEEKDAY_SHORT = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'] as const;

export function BackLink({ onClick, label = 'Wróć' }: { onClick: () => void; label?: string }) {
  return (
    <button className="link back" onClick={onClick}>
      ‹ {label}
    </button>
  );
}

/** Destructive action in two taps: first asks, second does it. */
export function ConfirmButton({
  label,
  confirmLabel,
  question,
  onConfirm,
}: {
  label: string;
  confirmLabel: string;
  question: ReactNode;
  onConfirm: () => void | Promise<void>;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <button className="link danger" onClick={() => setAsking(true)}>
        {label}
      </button>
    );
  return (
    <div className="confirm">
      <p>{question}</p>
      <div className="row">
        <button className="btn danger-btn" onClick={() => void onConfirm()}>
          {confirmLabel}
        </button>
        <button className="btn secondary" onClick={() => setAsking(false)}>
          Anuluj
        </button>
      </div>
    </div>
  );
}

/** Compact − value + control for small integers (sets, rest). */
export function MiniStepper({
  value,
  step,
  min,
  max,
  format = String,
  onChange,
  label,
}: {
  value: number;
  step: number;
  min: number;
  max: number;
  format?: (n: number) => string;
  onChange: (n: number) => void;
  label: string;
}) {
  const [shown, setShown] = useOptimistic(value);
  const set = (n: number) => {
    setShown(n);
    onChange(n);
  };
  return (
    <div className="mini-stepper" role="group" aria-label={label}>
      <button aria-label={`${label}: mniej`} disabled={shown <= min} onClick={() => set(Math.max(min, shown - step))}>
        −
      </button>
      <span>{format(shown)}</span>
      <button aria-label={`${label}: więcej`} disabled={shown >= max} onClick={() => set(Math.min(max, shown + step))}>
        +
      </button>
    </div>
  );
}

export function WeekdaySelect({
  value,
  onChange,
  label = 'Dzień tygodnia',
  className = '',
  ariaLabel,
  noneLabel = 'bez dnia (poza kolejką)',
}: {
  value: Weekday | null;
  onChange: (d: Weekday | null) => void;
  label?: string;
  className?: string;
  ariaLabel?: string;
  noneLabel?: string;
}) {
  const [shown, setShown] = useOptimistic(value);
  return (
    <label className={`field ${className}`}>
      <span>{label}</span>
      <select
        className="select"
        aria-label={ariaLabel}
        value={shown === null ? '' : String(shown)}
        onChange={(e) => {
          const d = e.target.value === '' ? null : (Number(e.target.value) as Weekday);
          setShown(d);
          onChange(d);
        }}
      >
        <option value="">{noneLabel}</option>
        {WEEKDAY_NAMES.map((n, i) => (
          <option key={i} value={i}>
            {n}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Multi-select of weekdays as 7 toggle chips. */
export function WeekdayChips({ value, onChange }: { value: Weekday[]; onChange: (d: Weekday[]) => void }) {
  return (
    <div className="chips" role="group" aria-label="Dni tygodnia">
      {WEEKDAY_SHORT.map((s, i) => {
        const d = i as Weekday;
        const on = value.includes(d);
        return (
          <button
            key={i}
            className={`chip ${on ? 'on' : ''}`}
            aria-pressed={on}
            aria-label={WEEKDAY_NAMES[i]}
            onClick={() => onChange(on ? value.filter((x) => x !== d) : [...value, d])}
          >
            {s}
          </button>
        );
      })}
    </div>
  );
}

export const formatRest = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s} s`);
