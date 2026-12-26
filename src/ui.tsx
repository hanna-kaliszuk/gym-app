import { useState, type ReactNode } from 'react';
import type { Weekday } from './db/types';
import { WEEKDAY_NAMES } from './domain/dates';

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
  return (
    <div className="mini-stepper" role="group" aria-label={label}>
      <button aria-label={`${label}: mniej`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}>
        −
      </button>
      <span>{format(value)}</span>
      <button aria-label={`${label}: więcej`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}>
        +
      </button>
    </div>
  );
}

export function WeekdaySelect({
  value,
  onChange,
  label = 'Dzień tygodnia',
}: {
  value: Weekday | null;
  onChange: (d: Weekday | null) => void;
  label?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <select
        className="select"
        value={value === null ? '' : String(value)}
        onChange={(e) => onChange(e.target.value === '' ? null : (Number(e.target.value) as Weekday))}
      >
        <option value="">bez dnia (poza kolejką)</option>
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
