import { useState } from 'react';
import { matchesSearch, type Exercise } from '../../../core';
import { BackLink, SearchIcon } from '../../components';
import { planTitle } from '../../format';
import { TYPE_LABEL } from '../exercises/ExerciseForm';

/**
 * Exercises to add to a plan: tapping one adds it (saved with the plan); those already in the plan are marked.
 * The library itself is in Ustawienia (settings/ExercisesPage.tsx).
 */
export function ExercisePicker({
  planName,
  exercises,
  chosen,
  onPick,
  onNew,
  onBack,
}: {
  planName: string;
  exercises: Exercise[];
  /** Ids of those in the plan. */
  chosen: string[];
  onPick: (id: string) => void;
  onNew: () => void;
  onBack: () => void;
}) {
  const [query, setQuery] = useState('');
  const active = exercises.filter((e) => matchesSearch(e.name, query));

  return (
    <>
      <BackLink onClick={onBack} label={planTitle(planName)} />
      <h2 className="section-title">Dodaj ćwiczenie do planu {planName}</h2>
      <label className="search-field">
        <SearchIcon />
        <input type="search" aria-label="Szukaj ćwiczenia" placeholder="Szukaj" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <button className="btn" onClick={onNew}>
        + Nowe ćwiczenie
      </button>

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
              {chosen.includes(e.id) ? (
                <span className="muted small">w planie</span>
              ) : (
                <button className="link" onClick={() => onPick(e.id)}>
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
