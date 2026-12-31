import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode, type InputHTMLAttributes } from 'react';
import { WEEKDAY_NAMES, type Weekday } from '../core';
import { useKeyboardHeight } from './hooks';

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

/** One of a few, in the look of the tabs. */
export function Choice<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="kinds even" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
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

/** A sheet of text: a file. */
export function FileIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M13.5 3.5H7A1.5 1.5 0 0 0 5.5 5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8.5zM13.5 3.5v5h5M9 13h6M9 16.5h4" />
    </svg>
  );
}

/** Two arrows in a circle: a new version, checking for one. */
export function ArrowsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 11a8 8 0 0 0-14.3-4L3.5 9.2M3.5 4.5v4.7h4.7M4 13a8 8 0 0 0 14.3 4l2.2-2.2M20.5 19.5v-4.7h-4.7" />
    </svg>
  );
}

/** "!" of a waiting new version; the orange circle comes from the styles. */
export function ExclamationIcon() {
  return (
    <svg viewBox="0 0 17 17" fill="currentColor" stroke="none" aria-hidden="true">
      <rect x="7.4" y="3.6" width="2.2" height="6.2" rx="1.1" />
      <circle cx="8.5" cy="12.4" r="1.2" />
    </svg>
  );
}

/** The card a page of Ustawienia starts with: how things are now. Looks like the main card of „Dziś”. */
export function StatusCard({ title, mark, children }: { title: string; mark?: ReactNode; children: ReactNode }) {
  return (
    <section className="start-card">
      <div className="start-text">
        <h2>{title}</h2>
        <p className="muted">{children}</p>
      </div>
      {mark}
    </section>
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
      <button className="link" onClick={() => setAsking(true)}>
        {label}
      </button>
    );
  return (
    <div className="confirm">
      <p>{question}</p>
      <div className="row">
        <button className="btn" onClick={() => setAsking(false)}>
          Anuluj
        </button>
        <button className="btn secondary" onClick={() => void onConfirm()}>
          {confirmLabel}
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

/** Body measurements. */
export function RulerIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15.5 3.2l5.3 5.3L8.5 20.8l-5.3-5.3zM12.7 6l2 2M9.7 9l2.7 2.7M6.7 12l2 2" />
    </svg>
  );
}

export function CameraIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4.5 8h3l1.6-2.5h5.8L16.5 8h3A1.5 1.5 0 0 1 21 9.500v8a1.5 1.5 0 0 1-1.5 1.500h-15A1.5 1.5 0 0 1 3 17.500v-8A1.5 1.5 0 0 1 4.5 8zM8.5 13.3a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0" />
    </svg>
  );
}

export function CropIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 3v14h14M3 7h14v14" />
    </svg>
  );
}

export function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 5.5h14A1.5 1.5 0 0 1 20.5 7v12a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V7A1.5 1.5 0 0 1 5 5.5zM3.5 10.5h17M8 3v4M16 3v4" />
    </svg>
  );
}

export function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function CrossIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
      <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
    </svg>
  );
}

/** More about something. */
export function QuestionIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 8.6a4 4 0 1 1 6 3.4c-1.3.8-2 1.5-2 2.9M12 19.2v.1" />
    </svg>
  );
}

/** The arrow of what opens something, or (`back`) goes to the one before. */
export function ChevronIcon({ back = false }: { back?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={back ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
    </svg>
  );
}

/** Two arrows: leaves something out and goes on. */
export function SkipIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 6l6 6-6 6M13 6l6 6-6 6" />
    </svg>
  );
}

export function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4.5 10.5a6 6 0 1 0 12 0a6 6 0 1 0-12 0M15 15l5 5" />
    </svg>
  );
}

/** Lines getting shorter: only some of the list. */
export function FilterIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7h16M7.5 12h9M10.5 17h3" />
    </svg>
  );
}

/** Arrows up and down: the order of a list. */
export function SortIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 19V5M4.5 8.5L8 5l3.5 3.5M16 5v14M12.5 15.5L16 19l3.5-3.5" />
    </svg>
  );
}

/** Changing the order by hand; SortIcon chooses one of ready orders. */
export function OrderIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7h10M4 12h10M4 17h10M18.5 5v14M16 7.5L18.5 5 21 7.5M16 16.5l2.5 2.5 2.5-2.5" />
    </svg>
  );
}

/** The archive. */
export function BoxIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 4.5h16v4H4zM5.5 8.5v11h13v-11M10 12.5h4" />
    </svg>
  );
}

/** Back from the archive. */
export function RestoreIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4.5 5v5h5M4.9 10a7.8 7.8 0 1 1-.6 4.2" />
    </svg>
  );
}

export function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7M10.5 11v5M13.5 11v5" />
    </svg>
  );
}

/** A text field with its name above it and, if it has one, its unit inside on the right. */
export function TextField({ label, unit, invalid, ...input }: { label: string; unit?: string; invalid?: boolean } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="well-field">
      <span>{label}</span>
      <input {...input} aria-label={unit ? `${label} (${unit})` : undefined} aria-invalid={invalid || undefined} />
      {unit && <span className="unit">{unit}</span>}
    </label>
  );
}

let openDialogs = 0;
const dialogListeners = new Set<() => void>();
function countDialog(change: 1 | -1) {
  openDialogs += change;
  dialogListeners.forEach((l) => l());
}

/** Is any window (Dialog) open now? */
export function useDialogOpen(): boolean {
  return useSyncExternalStore(
    (l) => {
      dialogListeners.add(l);
      return () => dialogListeners.delete(l);
    },
    () => openDialogs > 0,
  );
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
  /** "sheet" = from the bottom ("solo" = the buttons of the workout behind are hidden; "start-sheet" = choosing a workout), "popup" = a short message in the middle, "window" = in the middle, in the style of „Dziś” ("calendar": a month in Postępy; "workouts": all workouts with an exercise; "photo": one opened from it takes its place; "update": a new version, see UpdateWindow). */
  className: 'sheet' | 'sheet solo' | 'sheet start-sheet' | 'popup' | 'window' | 'window calendar' | 'window workouts' | 'window photo' | 'window update' | 'window update leaving';
  role?: 'alertdialog';
  tapOutside?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const keyboard = useKeyboardHeight();
  // Above the keyboard: a sheet stands on it, a window is in the middle of what is left.
  const above =
    keyboard === 0 || className === 'popup'
      ? undefined
      : className.startsWith('window')
        ? { bottom: keyboard, maxHeight: `calc(100dvh - ${keyboard + 16}px - env(safe-area-inset-top))` }
        : { marginBottom: keyboard, maxHeight: `calc(100dvh - ${keyboard + 24}px)` };
  useEffect(() => {
    const d = dialog.current;
    d?.showModal();
    d?.focus(); // the window itself, not its first button
    countDialog(1);
    return () => {
      d?.close();
      countDialog(-1);
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className={className}
      role={role}
      aria-label={label}
      tabIndex={-1}
      style={above}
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

/**
 * A title of the app itself (not a name typed by the user) stays on one line: with a wide font of
 * the phone it gets smaller instead of taking the height that the page has counted on.
 */
export function OneLineTitle({ children }: { children: string }) {
  const title = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const h1 = title.current;
      if (!h1) return;
      h1.style.fontSize = '';
      h1.style.whiteSpace = 'nowrap';
      const size = parseFloat(getComputedStyle(h1).fontSize);
      // Rounded widths: without the 1 px the last letter could still go to the next line.
      const smaller = h1.scrollWidth > h1.clientWidth ? Math.floor((size * (h1.clientWidth - 1)) / h1.scrollWidth) : size;
      if (smaller < size) h1.style.fontSize = `${Math.max(20, smaller)}px`;
      if (smaller < 20) h1.style.whiteSpace = '';
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [children]);
  return <h1 ref={title}>{children}</h1>;
}
