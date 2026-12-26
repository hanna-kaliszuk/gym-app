import { useRef, useState } from 'react';
import { db } from '../db/db';
import { applyImport, buildImportPreview, type ImportPreview } from '../import/applyImport';
import { parsePlanMarkdown, type ParsedPlanFile } from '../import/planMarkdown';

interface Loaded {
  fileName: string;
  parsed: ParsedPlanFile;
  preview: ImportPreview;
}

/** "Importuj plan z pliku .md" — parse, show a preview, apply only after confirmation. */
export function ImportPlan({ onDone }: { onDone?: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  async function onFile(file: File) {
    setStatus(null);
    const parsed = parsePlanMarkdown(await file.text());
    const preview = buildImportPreview(parsed, {
      exercises: await db.exercises.toArray(),
      plans: await db.plans.toArray(),
      activities: await db.activities.toArray(),
    });
    setLoaded({ fileName: file.name, parsed, preview });
  }

  async function confirm() {
    if (!loaded) return;
    try {
      await applyImport(db, loaded.parsed);
      setLoaded(null);
      setStatus('Zaimportowano.');
      onDone?.();
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Import nie powiódł się');
    }
  }

  return (
    <div>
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
      {!loaded && (
        <button className="btn" onClick={() => input.current?.click()}>
          Importuj plan z pliku .md
        </button>
      )}
      {status && <p className="small">{status}</p>}
      {loaded && <Preview loaded={loaded} onConfirm={confirm} onCancel={() => setLoaded(null)} />}
    </div>
  );
}

function Preview({ loaded, onConfirm, onCancel }: { loaded: Loaded; onConfirm: () => void; onCancel: () => void }) {
  const { parsed, preview: p, fileName } = loaded;
  const hasErrors = parsed.errors.length > 0;
  const nothing =
    !p.exercisesToAdd.length && !p.exercisesToUpdate.length && !p.plansToAdd.length &&
    !p.plansToReplace.length && !p.activitiesToAdd.length && !p.activitiesToUpdate.length;

  return (
    <div className="card">
      <h2>Podgląd importu</h2>
      <p className="muted small">{fileName}</p>

      {hasErrors && (
        <>
          <p className="error">Błędy — popraw plik i spróbuj ponownie:</p>
          <ul className="small">
            {parsed.errors.map((e, i) => (
              <li key={i}>wiersz {e.line}: {e.message}</li>
            ))}
          </ul>
        </>
      )}
      {parsed.warnings.length > 0 && (
        <ul className="small muted">
          {parsed.warnings.map((w, i) => (
            <li key={i}>wiersz {w.line}: {w.message}</li>
          ))}
        </ul>
      )}

      {!hasErrors && (
        <ul className="small">
          {p.plansToAdd.length > 0 && <li>Nowe plany: {p.plansToAdd.join(', ')}</li>}
          {p.plansToReplace.length > 0 && <li>Plany z nową listą ćwiczeń: {p.plansToReplace.join(', ')}</li>}
          {p.exercisesToAdd.length > 0 && <li>Nowe ćwiczenia: {p.exercisesToAdd.length}</li>}
          {p.exercisesToUpdate.map((c) => (
            <li key={c.existing.id}>
              {c.existing.name}: {c.changes.join(', ')}
            </li>
          ))}
          {p.exercisesUnchanged > 0 && <li className="muted">Bez zmian: {p.exercisesUnchanged} ćwiczeń</li>}
          {p.activitiesToAdd.length > 0 && <li>Nowe aktywności: {p.activitiesToAdd.join(', ')}</li>}
          {p.activitiesToUpdate.length > 0 && <li>Zmienione aktywności: {p.activitiesToUpdate.join(', ')}</li>}
          {nothing && <li>Brak zmian.</li>}
          <li className="muted">Nic nie zostanie usunięte, historia zostaje.</li>
        </ul>
      )}

      <button className="btn" disabled={hasErrors || nothing} onClick={onConfirm}>
        Importuj
      </button>
      <button className="btn secondary" onClick={onCancel}>
        Anuluj
      </button>
    </div>
  );
}
