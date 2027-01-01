import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { errorText } from '../core';
import { BoxIcon, RestoreIcon, TrashIcon, useDialogOpen } from './components';
import { T } from './texts';

/**
 * In px. A finger has to go START to the left, clearly more sideways than up or down, before the
 * row moves at all: a light or shaky touch must not show what is under it. An open row moves sooner.
 */
const START = 28;
const START_OPEN = 10;
/** Of the way: let go past it, the row stays open. */
const ENOUGH = 0.4;
/** In px between two moves: let go this fast, a smaller part of the way is enough. */
const FLICK = 6;
const ENOUGH_FLICK = 0.2;

/** In px: a button and the space around it, as .swipe-under in theme.css. */
const BUTTON = 80;
const SPACE = 6;

const SLIDE_MS = 280; // as long as .swipe-content in theme.css
const FOLD_MS = 220; // as long as .swipe-row.leaving in theme.css

/** A row that goes away: it folds up (`leaving` = its id), then `action` runs. Ask first. Without `failure` the error says itself why. */
export function useLeavingRow() {
  const [leaving, setLeaving] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  function leave(id: string, action: () => Promise<void>, failure?: string) {
    setFailed(null);
    setLeaving(id);
    // Not cancelled when the screen changes: it was confirmed.
    window.setTimeout(() => {
      action()
        .catch((e: unknown) => setFailed(failure ?? errorText(e, T.common.failed)))
        .finally(() => setLeaving(null));
    }, FOLD_MS);
  }

  const error = failed && (
    <p className="error small" role="alert">
      {failed}
    </p>
  );
  return { leaving, leave, error };
}

/**
 * A row of a list. Swiped to the left it stays open, with „Usuń” (and „Archiwizuj”), or „Przywróć”,
 * under it; only a tap on one of them does something, and that is to ask first. A tap anywhere else, a swipe back or
 * the end of the question closes it, so at most one is open. `leaving`: gone from the list, folds up.
 */
export function SwipeRow({
  onDelete,
  onArchive,
  onRestore,
  leaving = false,
  children,
}: {
  onDelete?: () => void;
  onArchive?: () => void;
  onRestore?: () => void;
  leaving?: boolean;
  children: ReactNode;
}) {
  const buttons = [onDelete, onArchive, onRestore].filter(Boolean).length;
  const width = buttons * BUTTON + (buttons + 1) * SPACE;
  const [x, setX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [open, setOpen] = useState(false);
  // The buttons are there until the row is back in its place.
  const [shown, setShown] = useState(false);
  const row = useRef<HTMLLIElement>(null);
  const from = useRef<{ x: number; y: number } | null>(null);
  const last = useRef({ x: 0, by: 0 });
  const moved = useRef(false);
  const asking = useDialogOpen();

  function settle(toOpen: boolean) {
    setDragging(false);
    setOpen(toOpen);
    setX(toOpen ? -width : 0);
  }

  useEffect(() => {
    if (!shown || dragging || x < 0) return;
    const timer = window.setTimeout(() => setShown(false), SLIDE_MS);
    return () => window.clearTimeout(timer);
  }, [shown, dragging, x]);

  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      const target = e.target as Element;
      // A touch in the question over the list is not „anywhere else”: its end closes the row.
      if (!row.current?.contains(target) && target.closest('dialog') === row.current?.closest('dialog')) settle(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  });

  // The question was answered with „Anuluj”. Confirmed, the row folds up as it is.
  const wasAsking = useRef(asking);
  useEffect(() => {
    if (wasAsking.current && !asking && !leaving) settle(false);
    wasAsking.current = asking;
  });

  function down(e: PointerEvent) {
    if (!e.isPrimary || e.button !== 0) return;
    from.current = { x: e.clientX, y: e.clientY };
    last.current = { x: e.clientX, by: 0 };
    moved.current = false;
  }

  function move(e: PointerEvent) {
    if (!from.current || !e.isPrimary) return;
    const dx = e.clientX - from.current.x;
    const start = open ? START_OPEN : START;
    if (!moved.current) {
      // Not yet a swipe, or the list is being scrolled.
      const sideways = open ? Math.abs(dx) : -dx;
      if (sideways < start || sideways < 2 * Math.abs(e.clientY - from.current.y)) return;
      moved.current = true;
      from.current.x += Math.sign(dx) * start; // from its place, without a jump
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragging(true);
      setShown(true);
    }
    last.current = { x: e.clientX, by: e.clientX - last.current.x };
    const next = Math.min(0, (open ? -width : 0) + e.clientX - from.current.x);
    setX(next < -width ? -width + (next + width) / 4 : next); // past its place it resists
  }

  function end(done: boolean) {
    if (!from.current) return;
    from.current = null;
    if (!moved.current) return;
    const { by } = last.current;
    settle(done ? by <= FLICK && x < -width * (by < -FLICK ? ENOUGH_FLICK : ENOUGH) : open);
  }

  return (
    <li
      ref={row}
      className={`tap-row swipe-row ${leaving ? 'leaving' : ''} ${dragging ? 'dragging' : ''}`}
      style={shown ? ({ '--x': `${-x}px`, '--open': Math.min(1, -x / width) } as CSSProperties) : undefined}
    >
      {shown && (
        <div className={`swipe-under ${open ? 'ready' : ''}`}>
          {onDelete && (
            <button className="swipe-act" onClick={onDelete}>
              <TrashIcon />
              {T.common.remove}
            </button>
          )}
          {onArchive && (
            <button className="swipe-act archive" onClick={onArchive}>
              <BoxIcon />
              {T.common.archive}
            </button>
          )}
          {onRestore && (
            <button className="swipe-act restore" onClick={onRestore}>
              <RestoreIcon />
              {T.common.restore}
            </button>
          )}
        </div>
      )}
      <div
        className={`swipe-content ${shown ? 'open' : ''}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={() => end(true)}
        onPointerCancel={() => end(false)}
        // The end of a swipe is not a tap, and a tap on an open row only closes it.
        onClickCapture={(e) => {
          if (moved.current || open) e.stopPropagation();
          if (!moved.current && open) settle(false);
          moved.current = false;
        }}
      >
        {children}
      </div>
    </li>
  );
}
