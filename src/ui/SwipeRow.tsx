import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { TrashIcon } from './components';

/**
 * In px. A finger has to go START to the left, clearly more sideways than up or down, before the
 * row moves at all: a light or shaky touch must not show „Usuń”. Then the row follows it, at most
 * FARTHEST; let go past ENOUGH, it counts.
 */
const START = 28;
const ENOUGH = 88;
const FARTHEST = 140;

/**
 * A row of a list, swiped to the left to delete it: „Usuń” shows under it. The row itself deletes
 * nothing: `onSwipe` asks first. `leaving`: deleted, folds up.
 */
export function SwipeRow({ onSwipe, leaving = false, children }: { onSwipe: () => void; leaving?: boolean; children: ReactNode }) {
  const [x, setX] = useState(0);
  const [dragging, setDragging] = useState(false);
  // „Usuń” stays under the row until it is back in its place.
  const [open, setOpen] = useState(false);
  const from = useRef<{ x: number; y: number } | null>(null);
  const moved = useRef(false);

  function down(e: PointerEvent) {
    if (!e.isPrimary || e.button !== 0) return;
    from.current = { x: e.clientX, y: e.clientY };
    moved.current = false;
  }

  function move(e: PointerEvent) {
    if (!from.current || !e.isPrimary) return;
    const dx = e.clientX - from.current.x;
    if (!moved.current) {
      // Not yet a swipe, or the list is being scrolled.
      if (-dx < START || -dx < 2 * Math.abs(e.clientY - from.current.y)) return;
      moved.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragging(true);
    }
    const next = Math.max(-FARTHEST, Math.min(0, dx + START)); // from its place, without a jump
    setX(next);
    if (next < 0) setOpen(true);
  }

  function end(swiped: boolean) {
    from.current = null;
    setDragging(false);
    setX(0);
    if (x === 0) setOpen(false);
    if (swiped) onSwipe();
  }

  return (
    <li
      className={`tap-row swipe-row ${leaving ? 'leaving' : ''}`}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={() => end(x < -ENOUGH)}
      onPointerCancel={() => end(false)}
      // The end of a swipe is not a tap.
      onClickCapture={(e) => {
        if (moved.current) e.stopPropagation();
        moved.current = false;
      }}
    >
      {open && (
        <span className="swipe-under" aria-hidden="true">
          <TrashIcon />
          Usuń
        </span>
      )}
      <div
        className={`swipe-content ${dragging ? 'dragging' : ''} ${open ? 'open' : ''}`}
        style={x < 0 ? { transform: `translateX(${x}px)` } : undefined}
        onTransitionEnd={(e) => {
          if (e.target === e.currentTarget && x === 0) setOpen(false);
        }}
      >
        {children}
      </div>
    </li>
  );
}
