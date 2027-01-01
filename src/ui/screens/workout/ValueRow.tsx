import { useEffect, useRef, useState, type ReactNode } from 'react';
import { onEnter } from './LoadField';
import { T } from '../../texts';

/**
 * A row of numbers: one tap picks the result. The picked one is a text field, so tapping it again
 * opens the keyboard for anything outside the row. More than five are swiped sideways, starting
 * with the target in the middle; the row never moves by itself later, so a number cannot slide
 * away from under the finger.
 */
export function ValueRow({
  label,
  aside,
  unilateral = false,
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
  unilateral?: boolean;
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
          {unilateral ? <span className="muted"> · {T.workout.perSide}</span> : null}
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
