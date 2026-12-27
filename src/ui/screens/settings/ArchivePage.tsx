import { useState } from 'react';
import { deleteExercise, restoreExercise, useExerciseLibrary, type Exercise } from '../../../core';
import { ListRow, StatusCard } from '../../components';
import { TYPE_LABEL } from '../exercises/ExerciseForm';
import { RestoreExercise } from '../exercises/ExerciseWindows';

/** Archived exercises: their history stays, and they can come back. */
export function ArchivePage() {
  const data = useExerciseLibrary();
  const [picked, setPicked] = useState<Exercise | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!data) return null;
  const archived = data.exercises.filter((e) => e.archived);

  async function run(action: Promise<void>) {
    setPicked(null);
    setError(null);
    try {
      await action;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się. Spróbuj jeszcze raz.');
    }
  }

  return (
    <>
      {archived.length === 0 ? (
        <StatusCard title="Archiwum jest puste">Tu trafiają zarchiwizowane ćwiczenia.</StatusCard>
      ) : (
        <ul className="list surface-list link-list">
          {archived.map((e) => (
            <ListRow key={e.id} onClick={() => setPicked(e)}>
              <span className="activity-name">
                {e.name}
                <span className="muted small">{TYPE_LABEL[e.type]}</span>
              </span>
            </ListRow>
          ))}
        </ul>
      )}
      {error && (
        <p className="error small" role="alert">
          {error}
        </p>
      )}
      {picked && (
        <RestoreExercise
          exercise={picked}
          onRestore={() => void run(restoreExercise(picked.id))}
          onDelete={() => void run(deleteExercise(picked.id))}
          onClose={() => setPicked(null)}
        />
      )}
    </>
  );
}
