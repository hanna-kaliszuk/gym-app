import { useState } from 'react';
import { addExerciseToPlan, matchesSearch, useExerciseLibrary, type Exercise } from '../../../core';
import { BackLink, SearchIcon } from '../../components';
import { TYPE_LABEL } from '../exercises/ExerciseForm';

/**
 * Exercises to add to a plan: tapping one adds it; those already in the plan are marked.
 * The library itself is in Ustawienia (settings/ExercisesPage.tsx).
 */
export function ExercisePicker({ planId, onNew, onBack }: { planId: string; onNew: () => void; onBack: () => void }) {
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const data = useExerciseLibrary(planId);
  if (!data) return null;

  const active = data.exercises.filter((e) => !e.archived && matchesSearch(e.name, query));
  const inPlan = new Set(data.plan?.items.map((i) => i.exerciseId));

  async function pick(e: Exercise) {
    setError(null);
    try {
      await addExerciseToPlan(planId, e.id);
      onBack();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się dodać');
    }
  }

  return (
    <>
      <BackLink onClick={onBack} label={data.plan ? `Plan ${data.plan.name}` : 'Wróć'} />
      <h2 className="section-title">Dodaj ćwiczenie do planu {data.plan?.name}</h2>
      <label className="search-field">
        <SearchIcon />
        <input type="search" aria-label="Szukaj ćwiczenia" placeholder="Szukaj" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <button className="btn" onClick={onNew}>
        + Nowe ćwiczenie
      </button>
      {error && <p className="error">{error}</p>}

      <div className="card" style={{ marginTop: 12 }}>
        {active.length === 0 && <p className="muted">Brak ćwiczeń{query.trim() ? ' pasujących do wyszukiwania' : ''}.</p>}
        <ul className="list">
          {active.map((e) => (
            <li key={e.id}>
              <span>
                {e.name}
                <br />
                <span className="muted small">
                  {TYPE_LABEL[e.type]} · {e.lower}–{e.upper}
                  {e.type === 'time' ? ' s' : ''}
                  {e.unilateral ? ' · jednostronne' : ''}
                </span>
              </span>
              {inPlan.has(e.id) ? (
                <span className="muted small">w planie</span>
              ) : (
                <button className="link" onClick={() => pick(e)}>
                  Dodaj
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
