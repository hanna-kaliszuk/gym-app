import { useRef, useState, type ReactNode } from 'react';
import { errorText, importPlan, readPlanFile, type PlanFile } from '../../core';
import { Dialog, WarningIcon } from '../components';
import { T } from '../texts';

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
      setError(T.common.fileNotRead);
    }
  }

  async function confirm() {
    if (!loaded) return;
    setBusy(true);
    try {
      await importPlan(loaded);
      setDone(true);
    } catch (e) {
      setError(errorText(e, T.importing.failed));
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

/** Only what matters: what is new, what changes, and what would be lost. */
function Preview({ file, busy, onConfirm, onClose }: { file: PlanFile; busy: boolean; onConfirm: () => void; onClose: () => void }) {
  const { parsed, preview: p } = file;
  const facts: [string, string | number][] = [
    [T.importing.newPlans, p.plansToAdd.join(', ')],
    [T.importing.newExercises, p.exercisesToAdd.length],
    [T.importing.changedExercises, p.exercisesToUpdate.length],
    [T.importing.newActivities, p.activitiesToAdd.join(', ')],
    [T.importing.changedActivities, p.activitiesToUpdate.join(', ')],
  ];
  const shown = facts.filter(([, value]) => value);
  const nothing = shown.length === 0 && p.plansToReplace.length === 0;

  return (
    <Dialog label={T.importing.preview} className="window" onClose={onClose}>
      <h2>{T.importing.preview}</h2>
      {nothing && <p>{T.importing.nothing}</p>}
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
            {T.importing.replaced(p.plansToReplace.join(', '))}
          </span>
        </div>
      )}
      {parsed.warnings.slice(0, MAX_SHOWN).map((w, i) => (
        <p key={i} className="small muted">
          {T.importing.rowSays(w.line, w.message)}
        </p>
      ))}
      <More count={parsed.warnings.length} />
      {nothing ? (
        <button className="btn secondary only" onClick={onClose}>
          {T.common.close}
        </button>
      ) : (
        <div className="row">
          <button className="btn secondary cancel" disabled={busy} onClick={onClose}>
            {T.common.cancel}
          </button>
          <button className="btn" disabled={busy} onClick={onConfirm}>
            {T.importing.import}
          </button>
        </div>
      )}
    </Dialog>
  );
}

/** A file with thousands of bad rows would freeze the phone, and nobody reads more than the first ones. */
const MAX_SHOWN = 50;

function More({ count }: { count: number }) {
  return count > MAX_SHOWN ? <p className="small muted">{T.importing.more(count - MAX_SHOWN)}</p> : null;
}

function FileErrors({ errors, onClose }: { errors: PlanFile['parsed']['errors']; onClose: () => void }) {
  return (
    <Dialog label={T.importing.errors} className="window" role="alertdialog" onClose={onClose}>
      <div className="problem">
        <span className="problem-icon">
          <WarningIcon />
        </span>
        <h2>{T.importing.errors}</h2>
        <p>{T.importing.fixThem}</p>
      </div>
      <ul className="problems">
        {errors.slice(0, MAX_SHOWN).map((e, i) => (
          <li key={i}>
            <span className="problem-line">{T.importing.row(e.line)}</span>
            <span className="problem-text">{e.message}</span>
          </li>
        ))}
      </ul>
      <More count={errors.length} />
      <button className="btn secondary only" onClick={onClose}>
        {T.common.close}
      </button>
    </Dialog>
  );
}
