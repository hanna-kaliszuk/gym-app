import { useState } from 'react';
import { resetAllData } from '../../../core';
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
    <>
      <div className="surface-card reset-card">
        <h2>Tego nie da się cofnąć</h2>
        <p>
          Znikną wszystkie plany, ćwiczenia, treningi, aktywności, pomiary i{'\u00a0'}zdjęcia. Aplikacja zostanie
          wyzerowana.
        </p>
        <p>Jeśli chcesz coś zachować, najpierw zrób kopię zapasową.</p>
        <button className="btn action update-btn" onClick={onBackup}>
          Kopia zapasowa
        </button>
      </div>
      <p className="page-note reset-ask" id="reset-phrase">
        Aby usunąć wszystkie dane, przepisz: <strong className="reset-phrase">{PHRASE}</strong>
      </p>
      <label className="well-field reset-field">
        <input
          aria-label="Potwierdzenie"
          aria-describedby="reset-phrase"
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
      {failed && (
        <p className="page-message error" role="alert">
          Nie udało się wyzerować. Dane nie zostały zmienione.
        </p>
      )}
      <button className="btn action danger-btn page-btn" disabled={!allowed || busy} onClick={() => void reset()}>
        {busy ? 'Zeruję…' : 'Wyzeruj dane'}
      </button>
    </>
  );
}
