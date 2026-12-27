import { useEffect, useRef, useState, type ReactNode } from 'react';
import { WEEKDAY_NAMES, type Weekday } from '../core';
import { useKeyboardHeight } from './hooks';
import { periodLabel, periodOf, RANGES, type PeriodChoice } from './periods';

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

/**
 * Week / month / 3 months / year, with arrows to the earlier ones. Choosing a range (also the
 * same one again) goes back to the current period.
 */
export function PeriodPicker({
  value,
  onChange,
  oldest,
}: {
  value: PeriodChoice;
  onChange: (choice: PeriodChoice) => void;
  /** Time of the oldest data: no going back beyond it. */
  oldest: number;
}) {
  const period = periodOf(value, new Date());
  const move = (by: number) => onChange({ ...value, back: value.back + by });
  return (
    <>
      <div className="range" role="radiogroup" aria-label="Zakres">
        {RANGES.map((r) => (
          <button key={r.id} role="radio" aria-checked={value.range === r.id} onClick={() => onChange({ range: r.id, back: 0 })}>
            {r.label}
          </button>
        ))}
      </div>
      <div className="period-nav">
        <button className="icon-btn" aria-label="Wcześniejszy okres" disabled={period.start.getTime() <= oldest} onClick={() => move(1)}>
          ‹
        </button>
        <span aria-live="polite">{periodLabel(value.range, period)}</span>
        <button className="icon-btn" aria-label="Późniejszy okres" disabled={value.back === 0} onClick={() => move(-1)}>
          ›
        </button>
      </div>
    </>
  );
}

/** Needs attention; always next to words that say what. */
export function PencilIcon() {
  return (
    <svg className="pencil" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 3L8 18.5 4 20z" />
    </svg>
  );
}

export function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 5.5v13l10.5-6.5z" />
    </svg>
  );
}

/** The tick of everything done; drawn like the other icons. */
export function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path pathLength={1} d="M5.5 12.5l4.2 4.2 8.8-9.2" />
    </svg>
  );
}

export function WarningIcon() {
  return (
    <svg className="warning-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3.5 2.5 20h19zM12 10v4.5M12 17.2v.1" />
    </svg>
  );
}

/** A list row that opens something: the whole row is the button. */
export function ListRow({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <li className="tap-row">
      <button onClick={onClick}>
        <span>{children}</span>
        <span className="chevron" aria-hidden="true">
          ›
        </span>
      </button>
    </li>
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

/**
 * False for a moment after mounting. For a button that appears where another one was just
 * tapped: a double tap must not also do the next step.
 */
export function useSettled(): boolean {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setSettled(true), 500);
    return () => window.clearTimeout(id);
  }, []);
  return settled;
}

/**
 * A window over the screen; mount it to open, unmount to close. The screen behind is inactive;
 * Esc and a tap outside call `onClose` (with `tapOutside={false}` only Esc: nothing typed is lost).
 */
export function Dialog({
  label,
  className,
  role,
  tapOutside = true,
  onClose,
  children,
}: {
  label: string;
  /** "sheet" = from the bottom ("solo" = the buttons of the workout behind are hidden), "popup" = in the middle. */
  className: 'sheet' | 'sheet solo' | 'popup';
  role?: 'alertdialog';
  tapOutside?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const keyboard = useKeyboardHeight();
  useEffect(() => {
    const d = dialog.current;
    d?.showModal();
    d?.focus(); // the window itself, not its first button
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className={className}
      role={role}
      aria-label={label}
      tabIndex={-1}
      // A sheet at the bottom has to move above the keyboard.
      style={keyboard > 0 && className !== 'popup' ? { marginBottom: keyboard, maxHeight: `calc(100dvh - ${keyboard + 24}px)` } : undefined}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // A tap outside the content lands on the dialog itself.
      onClick={(e) => tapOutside && e.target === e.currentTarget && onClose()}
    >
      <div className="dialog-body">{children}</div>
    </dialog>
  );
}
