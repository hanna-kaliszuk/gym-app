import { useState } from 'react';
import { resetAllData } from '../../../core';
import { Dialog } from '../../components';
import { applyTheme } from '../../theme';
import { forgetHints } from '../progress/Overview';

/** Has to be typed in, letter by letter, before anything is deleted. */
const PHRASE = 'chcewyzerowacwszystkiedane';

/** Deletes everything in the app. At the very bottom of Ustawienia, and never with one tap. */
export function ResetData({ onDone }: { onDone: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn raised danger-btn page-btn reset-btn" onClick={() => setOpen(true)}>
        Wyzeruj dane
      </button>
      {open && <ResetWindow onDone={onDone} onClose={() => setOpen(false)} />}
    </>
  );
}

function ResetWindow({ onDone, onClose }: { onDone: () => void; onClose: () => void }) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const allowed = typed.trim() === PHRASE;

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
    <Dialog
      label="Wyzerować wszystkie dane?"
      className="window"
      role="alertdialog"
      tapOutside={false}
      // Not in the middle of deleting.
      onClose={() => !busy && onClose()}
    >
      <h2>Wyzerować wszystkie dane?</h2>
      <p className="muted">
        Znikną plany, ćwiczenia, treningi, aktywności, pomiary i zdjęcia. <strong>Tego nie da się cofnąć.</strong> Jeśli chcesz je
        zachować, najpierw wyeksportuj kopię.
      </p>
      <p className="muted reset-ask" id="reset-phrase">
        Aby potwierdzić, przepisz: <strong className="reset-phrase">{PHRASE}</strong>
      </p>
      <div className="surface-fields reset-field">
        <label>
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
      </div>
      {failed && (
        <p className="error small" role="alert">
          Nie udało się wyzerować. Dane nie zostały zmienione.
        </p>
      )}
      <div className="row even">
        <button className="btn secondary cancel" disabled={busy} onClick={onClose}>
          Anuluj
        </button>
        <button className="btn danger-btn" disabled={!allowed || busy} onClick={() => void reset()}>
          Wyzeruj
        </button>
      </div>
    </Dialog>
  );
}
