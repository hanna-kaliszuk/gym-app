import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../../db/db';
import { addPlanItem } from '../../db/plans';
import type { Exercise } from '../../db/types';
import { nameKey } from '../../import/planMarkdown';
import { BackLink } from '../../ui';
import { TYPE_OPTIONS } from './ExerciseForm';

const typeLabel = (t: Exercise['type']) => TYPE_OPTIONS.find((o) => o.value === t)!.label;

/**
 * The exercise library. In "pick" mode (opened from a plan) tapping an exercise adds it to
 * that plan; exercises already in the plan are marked.
 */
export function ExerciseLibrary({
  pickForPlanId,
  onOpen,
  onNew,
  onBack,
}: {
  pickForPlanId?: string;
  onOpen: (id: string) => void;
  onNew: () => void;
  onBack?: () => void;
}) {
  const [query, setQuery] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const data = useLiveQuery(async () => ({
    exercises: (await db.exercises.toArray()).sort((a, b) => a.name.localeCompare(b.name)),
    plan: pickForPlanId ? await db.plans.get(pickForPlanId) : undefined,
  }), [pickForPlanId]);
  if (!data) return null;

  const q = nameKey(query);
  const match = (e: Exercise) => !q || nameKey(e.name).includes(q);
  const active = data.exercises.filter((e) => !e.archived && match(e));
  const archived = data.exercises.filter((e) => e.archived && match(e));
  const inPlan = new Set(data.plan?.items.map((i) => i.exerciseId));

  async function pick(e: Exercise) {
    setError(null);
    try {
      await addPlanItem(db, pickForPlanId!, e.id);
      onBack?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się dodać');
    }
  }

  return (
    <>
      {onBack && <BackLink onClick={onBack} label={data.plan ? `Plan ${data.plan.name}` : 'Wróć'} />}
      {pickForPlanId && <h2 className="section-title">Dodaj ćwiczenie do planu {data.plan?.name}</h2>}
      <input
        className="input search"
        type="search"
        placeholder="Szukaj ćwiczenia"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <button className="btn" onClick={onNew}>
        + Nowe ćwiczenie
      </button>
      {error && <p className="error">{error}</p>}

      <div className="card" style={{ marginTop: 12 }}>
        {active.length === 0 && <p className="muted">Brak ćwiczeń{q ? ' pasujących do wyszukiwania' : ''}.</p>}
        <ul className="list">
          {active.map((e) => (
            <li key={e.id}>
              <span>
                {e.name}
                <br />
                <span className="muted small">
                  {typeLabel(e.type)} · {e.lower}–{e.upper}
                  {e.type === 'time' ? ' s' : ''}
                  {e.unilateral ? ' · jednostronne' : ''}
                </span>
              </span>
              {pickForPlanId ? (
                inPlan.has(e.id) ? (
                  <span className="muted small">w planie</span>
                ) : (
                  <button className="link" onClick={() => pick(e)}>
                    Dodaj
                  </button>
                )
              ) : (
                <button className="link" onClick={() => onOpen(e.id)}>
                  Edytuj
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>

      {!pickForPlanId && archived.length > 0 && (
        <div className="card">
          <button className="link" onClick={() => setShowArchived(!showArchived)}>
            {showArchived ? 'Ukryj archiwum' : `Archiwum (${archived.length})`}
          </button>
          {showArchived && (
            <ul className="list">
              {archived.map((e) => (
                <li key={e.id}>
                  <span className="muted">{e.name}</span>
                  <button className="link" onClick={() => onOpen(e.id)}>
                    Otwórz
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}
