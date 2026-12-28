import { useEffect, useRef, useState } from 'react';
import { resetAllData, useLastExport } from '../../../core';
import { LONG_DATE } from '../../format';
import { useKeyboardHeight } from '../../hooks';
import { applyTheme } from '../../theme';
import { forgetHints } from '../progress/Overview';

/** Has to be typed in, letter by letter, before anything is deleted. */
const PHRASE = 'chcewyzerowacwszystkiedane';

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
      forgetHints();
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
        <h2>Tego nie da się cofnąć</h2>
        <p>
          Znikną wszystkie plany, ćwiczenia, treningi, aktywności, pomiary i{'\u00a0'}zdjęcia. Aplikacja zostanie
          wyzerowana.
        </p>
        <p>Jeśli chcesz coś zachować, najpierw zrób kopię zapasową.</p>
        <p>
          {lastExport === undefined
            ? '\u00a0'
            : lastExport === null
              ? 'Nie masz jeszcze kopii.'
              : `Ostatnia kopia: ${LONG_DATE.format(lastExport)}.`}
        </p>
        <button className="btn action update-btn" onClick={onBackup}>
          Kopia zapasowa
        </button>
      </div>
      <p className="page-note reset-ask" id="reset-phrase">
        Aby usunąć wszystkie dane, przepisz: <strong className="reset-phrase">{PHRASE}</strong>
      </p>
      <label className="well-field reset-field">
        <input
          ref={input}
          style={keyboard > 0 ? { scrollMarginBottom: keyboard + 124 } : undefined}
          aria-label="Potwierdzenie"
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
        {failed ? 'Nie udało się wyzerować. Dane nie zostały zmienione.' : mistyped && 'Tekst się nie zgadza.'}
      </p>
      <button
        className="btn action danger-btn reset-btn"
        style={keyboard > 0 ? { bottom: keyboard + 12 } : undefined}
        disabled={!allowed || busy}
        onClick={() => void reset()}
      >
        {busy ? 'Zeruję…' : 'Wyzeruj dane'}
      </button>
    </div>
  );
}
