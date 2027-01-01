import { useEffect, useRef, useState } from 'react';
import { resetAllData, useLastExport } from '../../../core';
import { LONG_DATE } from '../../format';
import { useKeyboardHeight } from '../../hooks';
import { applyTheme } from '../../theme';
import { T } from '../../texts';

/** Has to be typed in, letter by letter, before anything is deleted. */
const PHRASE = T.reset.phrase;

/** The page that deletes everything in the app: first what will happen, then the phrase. */
export function ResetData({ onDone, onBackup }: { onDone: () => void; onBackup: () => void }) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const allowed = typed === PHRASE;
  const mistyped = !allowed && typed.length >= PHRASE.length;
  const lastExport = useLastExport();

  // The button stands on the keyboard (theme.css), and the field stays above the button.
  const keyboard = useKeyboardHeight();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (keyboard > 0) input.current?.scrollIntoView({ block: 'nearest' });
  }, [keyboard]);

  async function reset() {
    if (!allowed || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await resetAllData();
      applyTheme('light'); // as on the first launch
      onDone();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <div style={keyboard > 0 ? { paddingBottom: keyboard + 88 } : undefined}>
      <div className="surface-card reset-card">
        <h2>{T.common.noUndo}</h2>
        <p>
          {T.reset.everythingGone}
        </p>
        <p>{T.reset.backupFirst}</p>
        <p>
          {lastExport === undefined
            ? '\u00a0'
            : lastExport === null
              ? T.reset.noBackup
              : T.reset.lastBackup(LONG_DATE.format(lastExport))}
        </p>
        <button className="btn action update-btn" onClick={onBackup}>
          {T.reset.backup}
        </button>
      </div>
      <p className="page-note reset-ask" id="reset-phrase">
        {T.reset.type(<strong className="reset-phrase">{PHRASE}</strong>)}
      </p>
      <label className="well-field reset-field">
        <input
          ref={input}
          style={keyboard > 0 ? { scrollMarginBottom: keyboard + 124 } : undefined}
          aria-label={T.reset.confirmation}
          aria-describedby="reset-phrase reset-hint"
          aria-invalid={mistyped || undefined}
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          // Typed, not pasted: that is the safeguard.
          onPaste={(e) => e.preventDefault()}
          onDrop={(e) => e.preventDefault()}
        />
      </label>
      {/* Its place is always kept, so that the button does not jump. */}
      <p className="reset-hint error" id="reset-hint" role="status">
        {failed ? T.reset.failed : mistyped && T.reset.mistyped}
      </p>
      <button
        className="btn raised reset-btn"
        style={keyboard > 0 ? { bottom: keyboard + 12 } : undefined}
        disabled={!allowed || busy}
        onClick={() => void reset()}
      >
        {busy ? T.reset.resetting : T.reset.reset}
      </button>
    </div>
  );
}
