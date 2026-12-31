import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CheckIcon } from './components';
import { LeaveUnsaved } from './screens/RemoveFromDay';

/** What a page can ask of the frame around it: the title row and the bar at the bottom. Provided by App. */
interface Shell {
  /** Something here is not saved; the text says what would be lost. null = nothing. */
  hold: (text: string | null) => void;
  /** Runs `go`, which leads away; with something not saved it asks first. */
  leave: (go: () => void) => void;
  /** Takes the whole screen: no bar at the bottom, a cross in the title row. null = the usual frame. */
  cover: (onClose: (() => void) | null) => void;
  /** A short note over the bar that goes away by itself. */
  say: (text: string) => void;
}

const nothing = () => {};
const ShellContext = createContext<Shell>({ hold: nothing, leave: (go) => go(), cover: nothing, say: nothing });
export const ShellProvider = ShellContext.Provider;
export const useShell = () => useContext(ShellContext);

/** For as long as `text` is given, every way out of the page asks first. */
export function useUnsaved(text: string | null): void {
  const { hold } = useShell();
  useLayoutEffect(() => {
    hold(text);
    return () => hold(null);
  }, [hold, text]);
}

/** `onClose` = the cross; null = not now. It must not change with each render. */
export function useWholeScreen(onClose: (() => void) | null): void {
  const { cover } = useShell();
  useLayoutEffect(() => {
    cover(onClose);
    return () => cover(null);
  }, [cover, onClose]);
}

const NOTE_MS = 3000;

/** The state behind it, for App. `ui` = the question and the note. */
export function useShellState() {
  const [held, setHeld] = useState<string | null>(null);
  const [onClose, setOnClose] = useState<(() => void) | null>(null);
  const [asking, setAsking] = useState<{ text: string; go: () => void } | null>(null);
  const [note, setNote] = useState<{ text: string } | null>(null);
  const now = useRef<string | null>(null);

  const hold = useCallback((text: string | null) => {
    now.current = text;
    setHeld(text);
  }, []);
  const shell = useMemo<Shell>(
    () => ({
      hold,
      leave: (go) => (now.current === null ? go() : setAsking({ text: now.current, go })),
      cover: (close) => setOnClose(() => close),
      say: (text) => setNote({ text }),
    }),
    [hold],
  );

  useEffect(() => {
    if (!note) return;
    const id = window.setTimeout(() => setNote(null), NOTE_MS);
    return () => window.clearTimeout(id);
  }, [note]);

  const ui: ReactNode = (
    <>
      {asking && (
        <LeaveUnsaved
          onLeave={() => {
            setAsking(null);
            hold(null);
            asking.go();
          }}
          onClose={() => setAsking(null)}
        >
          {asking.text}
        </LeaveUnsaved>
      )}
      {/* Always there, so that a screen reader notices the text. */}
      <div className="note" role="status">
        {note && (
          <span>
            <CheckIcon />
            {note.text}
          </span>
        )}
      </div>
    </>
  );
  return { shell, unsaved: held !== null, onClose, ui };
}
