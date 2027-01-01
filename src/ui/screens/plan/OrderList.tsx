import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { T } from '../../texts';

/** In px from the top and the bottom of the screen: held there, the page scrolls by itself. */
const EDGE_TOP = 110;
const EDGE_BOTTOM = 140;
const SCROLL_STEP = 7;

const move = <T,>(list: T[], from: number, to: number): T[] => {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};

/**
 * Rows put in order by dragging the grip on the right (the rest of a row still scrolls the page), or
 * with the arrow keys on it. The new order shows at once; `onMove` saves it and says if it worked.
 */
export function OrderList<T extends { key: string; name: string }>({
  rows,
  onMove,
  children,
}: {
  rows: T[];
  onMove: (from: number, to: number) => Promise<boolean>;
  children: (row: T, position: number) => ReactNode;
}) {
  const [shown, setShown] = useState(rows);
  useEffect(() => setShown(rows), [rows]);
  const [drag, setDrag] = useState<{ from: number; to: number; by: number; height: number } | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const start = useRef<{ from: number; y: number; boxes: { top: number; height: number }[] } | null>(null);
  const finger = useRef(0);
  // Where the row is now; the state above can be one move behind when the finger goes up.
  const target = useRef(0);
  const dragging = drag !== null;

  function put(from: number, to: number) {
    if (from === to) return;
    setShown(move(shown, from, to));
    void onMove(from, to).then((saved) => !saved && setShown(rows));
  }

  function follow() {
    if (!start.current) return;
    const { from, y, boxes } = start.current;
    const own = boxes[from]!;
    const last = boxes[boxes.length - 1]!;
    // It stays within the list.
    const by = Math.max(boxes[0]!.top - own.top, Math.min(last.top + last.height - own.top - own.height, finger.current + window.scrollY - y));
    // A row gives way when the dragged one covers its half.
    const [top, bottom] = [own.top + by, own.top + own.height + by];
    const to = boxes.filter((b, i) => i !== from && b.top + b.height / 2 < (i < from ? top : bottom)).length;
    target.current = to;
    setDrag({ from, to, by, height: own.height });
  }

  function down(e: PointerEvent, from: number) {
    if (!e.isPrimary || e.button !== 0 || !list.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const boxes = [...list.current.children].map((li) => {
      const r = li.getBoundingClientRect();
      return { top: r.top + window.scrollY, height: r.height };
    });
    start.current = { from, y: e.clientY + window.scrollY, boxes };
    finger.current = e.clientY;
    follow();
  }

  function end(done: boolean) {
    const from = start.current?.from;
    start.current = null;
    if (from !== undefined && done) put(from, target.current);
    setDrag(null);
  }

  useEffect(() => {
    if (!dragging) return;
    let frame = requestAnimationFrame(function scroll() {
      const step = finger.current < EDGE_TOP ? -SCROLL_STEP : finger.current > window.innerHeight - EDGE_BOTTOM ? SCROLL_STEP : 0;
      if (step !== 0) {
        window.scrollBy(0, step);
        follow();
      }
      frame = requestAnimationFrame(scroll);
    });
    return () => cancelAnimationFrame(frame);
  }, [dragging]);

  function key(e: KeyboardEvent, from: number) {
    const to = from + (e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0);
    if (to === from) return;
    e.preventDefault();
    if (to >= 0 && to < shown.length) put(from, to);
  }

  /** Where a row would be if the finger went up now: its number. */
  function position(i: number): number {
    if (!drag) return i;
    if (i === drag.from) return drag.to;
    if (i > drag.from && i <= drag.to) return i - 1;
    if (i < drag.from && i >= drag.to) return i + 1;
    return i;
  }

  /** How far a row makes room for the one being dragged. */
  function shift(i: number): number {
    if (!drag) return 0;
    return i === drag.from ? drag.by : (position(i) - i) * drag.height;
  }

  return (
    <ul ref={list} className={`list surface-list ordering ${dragging ? 'moving' : ''}`}>
      {shown.map((row, i) => (
        <li
          key={row.key}
          className={`tap-row ${drag?.from === i ? 'held' : ''}`}
          style={dragging ? { transform: `translateY(${shift(i)}px)` } : undefined}
        >
          <div className="order-row">
            {children(row, position(i))}
            {/* A slider, so that a screen reader can move it up and down too. */}
            <span
              className="grip"
              role="slider"
              tabIndex={0}
              aria-label={T.plan.orderOf(row.name)}
              aria-orientation="vertical"
              aria-valuemin={1}
              aria-valuemax={shown.length}
              aria-valuenow={i + 1}
              aria-valuetext={T.common.place(i + 1, shown.length)}
              onKeyDown={(e) => key(e, i)}
              onPointerDown={(e) => down(e, i)}
              onPointerMove={(e) => {
                finger.current = e.clientY;
                follow();
              }}
              onPointerUp={() => end(true)}
              onPointerCancel={() => end(false)}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M5 9h14M5 15h14" />
              </svg>
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}
