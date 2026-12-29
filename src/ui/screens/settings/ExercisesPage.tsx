import { useLayoutEffect, useRef, useState } from 'react';
import { archiveExercise, deleteExercise, matchesSearch, useExerciseLibrary, type Exercise, type ExerciseType } from '../../../core';
import { BackLink, PlusIcon, SearchIcon, StatusCard } from '../../components';
import { SwipeRow, useLeavingRow } from '../../SwipeRow';
import { ExerciseForm, TYPE_LABEL } from '../exercises/ExerciseForm';
import { ExercisePage } from '../exercises/ExercisePage';
import { ArchiveExercise, DeleteExercise } from '../exercises/ExerciseWindows';
import { TypeFilter } from '../exercises/TypeFilter';

/** The exercise library (spec §4): a row opens the exercise, a swipe to the left archives or deletes it. */
export function ExercisesPage({ onBack }: { onBack: () => void }) {
  const data = useExerciseLibrary();
  const [query, setQuery] = useState('');
  const [type, setType] = useState<ExerciseType | ''>(''); // '' = all
  // Id of an exercise, or 'new'.
  const [open, setOpen] = useState<string | null>(null);
  const [asking, setAsking] = useState<{ to: 'archive' | 'delete'; exercise: Exercise } | null>(null);
  const { leaving, leave, error } = useLeavingRow();
  // Back from an exercise, the list is where it was.
  const scroll = useRef(0);
  useLayoutEffect(() => {
    if (!open) window.scrollTo(0, scroll.current);
  }, [open]);
  if (!data) return null;

  function show(what: string) {
    scroll.current = window.scrollY;
    setOpen(what);
  }

  const close = () => setOpen(null);
  if (open === 'new') return <ExerciseForm backLabel="Ćwiczenia" onDone={close} onCancel={close} />;
  if (open) return <ExercisePage exerciseId={open} backLabel="Ćwiczenia" onBack={close} />;

  const all = data.exercises.filter((e) => !e.archived);
  const shown = all.filter((e) => (!type || e.type === type) && matchesSearch(e.name, query));
  return (
    <>
      <BackLink onClick={onBack} label="Ustawienia" />
      {all.length === 0 ? (
        <>
          <StatusCard title="Brak ćwiczeń">Dodaj nowe ćwiczenie, aby zobaczyć listę.</StatusCard>
          <button className="btn raised" onClick={() => show('new')}>
            + Nowe ćwiczenie
          </button>
        </>
      ) : (
        <>
          <div className="find-row">
            <label className="search-field">
              <SearchIcon />
              <input type="search" aria-label="Szukaj ćwiczenia" placeholder="Szukaj" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <TypeFilter value={type} onChange={setType} />
            <button className="round-add" aria-label="Nowe ćwiczenie" onClick={() => show('new')}>
              <PlusIcon />
            </button>
          </div>
          {error}
          {shown.length === 0 ? (
            <p className="muted page-note">Nie ma takich ćwiczeń.</p>
          ) : (
            <ul className="list surface-list link-list">
              {shown.map((e) => (
                <SwipeRow
                  key={e.id}
                  leaving={e.id === leaving}
                  onArchive={() => setAsking({ to: 'archive', exercise: e })}
                  onDelete={() => setAsking({ to: 'delete', exercise: e })}
                >
                  <button onClick={() => show(e.id)}>
                    <span className="activity-name">
                      {e.name}
                      <span className="muted small">{TYPE_LABEL[e.type]}</span>
                    </span>
                    <span className="chevron" aria-hidden="true">
                      ›
                    </span>
                  </button>
                </SwipeRow>
              ))}
            </ul>
          )}
        </>
      )}
      {asking?.to === 'archive' && (
        <ArchiveExercise
          exercise={asking.exercise}
          onArchive={() => {
            setAsking(null);
            leave(asking.exercise.id, () => archiveExercise(asking.exercise.id), 'Nie udało się zarchiwizować. Spróbuj jeszcze raz.');
          }}
          onClose={() => setAsking(null)}
        />
      )}
      {asking?.to === 'delete' && (
        <DeleteExercise
          exercise={asking.exercise}
          onDelete={() => {
            setAsking(null);
            leave(asking.exercise.id, () => deleteExercise(asking.exercise.id), 'Nie udało się usunąć. Spróbuj jeszcze raz.');
          }}
          onClose={() => setAsking(null)}
        />
      )}
    </>
  );
}
