import { useRef, useState, type ReactNode } from 'react';
import { importPlan, readPlanFile, type PlanFile } from '../../core';
import { Dialog, WarningIcon } from '../components';

/**
 * A plan from a .md file: read it, show what would change, apply only after confirmation.
 * `ui` = the file input and the windows; it has to be on the page.
 */
export function usePlanImport(): { choose: () => void; done: boolean; error: string | null; ui: ReactNode } {
  const input = useRef<HTMLInputElement>(null);
  const [loaded, setLoaded] = useState<PlanFile | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onFile(file: File) {
    setDone(false);
    setError(null);
    try {
      setLoaded(await readPlanFile(file));
    } catch {
      setError('Nie udało się odczytać pliku.');
    }
  }

  async function confirm() {
    if (!loaded) return;
    setBusy(true);
    try {
      await importPlan(loaded);
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Import nie powiódł się');
    } finally {
      setLoaded(null);
      setBusy(false);
    }
  }

  const close = () => !busy && setLoaded(null);
  const ui = (
    <>
      <input
        ref={input}
        type="file"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void onFile(f);
          e.target.value = '';
        }}
      />
      {loaded &&
        (loaded.parsed.errors.length > 0 ? (
          <FileErrors errors={loaded.parsed.errors} onClose={close} />
        ) : (
          <Preview file={loaded} busy={busy} onConfirm={confirm} onClose={close} />
        ))}
    </>
  );
  return { choose: () => input.current?.click(), done, error, ui };
}

/** "Importuj plan z pliku .md" on the empty start screen. */
export function ImportPlan() {
  const { choose, done, error, ui } = usePlanImport();
  return (
    <div>
      <button className="btn" onClick={choose}>
        Importuj plan z pliku .md
      </button>
      <div role="status">
        {done && <p className="small">Zaimportowano.</p>}
        {error && <p className="error small">{error}</p>}
      </div>
      {ui}
    </div>
  );
}

/** Only what matters: what is new, what changes, and what would be lost. */
function Preview({ file, busy, onConfirm, onClose }: { file: PlanFile; busy: boolean; onConfirm: () => void; onClose: () => void }) {
  const { parsed, preview: p } = file;
  const facts: [string, string | number][] = [
    ['Nowe plany', p.plansToAdd.join(', ')],
    ['Nowe ćwiczenia', p.exercisesToAdd.length],
    ['Zmienione ćwiczenia', p.exercisesToUpdate.length],
    ['Nowe aktywności', p.activitiesToAdd.join(', ')],
    ['Zmienione aktywności', p.activitiesToUpdate.join(', ')],
  ];
  const shown = facts.filter(([, value]) => value);
  const nothing = shown.length === 0 && p.plansToReplace.length === 0;

  return (
    <Dialog label="Podgląd importu" className="window" onClose={onClose}>
      <h2>Podgląd importu</h2>
      {nothing && <p>Ten plik niczego nie zmieni.</p>}
      {shown.length > 0 && (
        <dl className="facts">
          {shown.map(([name, value]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {p.plansToReplace.length > 0 && (
        <div className="import-warning">
          <WarningIcon />
          <span>
            <strong>Zastąpi ćwiczenia w planach: {p.plansToReplace.join(', ')}.</strong> Ręczne zmiany w nich przepadną.
          </span>
        </div>
      )}
      {parsed.warnings.map((w, i) => (
        <p key={i} className="small muted">
          Wiersz {w.line}: {w.message}
        </p>
      ))}
      {nothing ? (
        <button className="btn secondary only" onClick={onClose}>
          Zamknij
        </button>
      ) : (
        <div className="row">
          <button className="btn secondary cancel" disabled={busy} onClick={onClose}>
            Anuluj
          </button>
          <button className="btn" disabled={busy} onClick={onConfirm}>
            Importuj
          </button>
        </div>
      )}
    </Dialog>
  );
}

function FileErrors({ errors, onClose }: { errors: PlanFile['parsed']['errors']; onClose: () => void }) {
  return (
    <Dialog label="Błędy w pliku" className="window" role="alertdialog" onClose={onClose}>
      <div className="problem">
        <span className="problem-icon">
          <WarningIcon />
        </span>
        <h2>Błędy w pliku</h2>
        <p>Popraw je i wybierz plik jeszcze raz.</p>
      </div>
      <ul className="problems">
        {errors.map((e, i) => (
          <li key={i}>
            <span className="problem-line">Wiersz {e.line}</span>
            <span className="problem-text">{e.message}</span>
          </li>
        ))}
      </ul>
      <button className="btn secondary only" onClick={onClose}>
        Zamknij
      </button>
    </Dialog>
  );
}
