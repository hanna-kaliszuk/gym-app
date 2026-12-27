import { useState } from 'react';
import { useExerciseUsage, type Exercise } from '../../../core';
import { Dialog } from '../../components';

/** The question before archiving: also from which plans the exercise disappears. */
export function ArchiveExercise({ exercise, onArchive, onClose }: { exercise: Exercise; onArchive: () => void; onClose: () => void }) {
  const usage = useExerciseUsage(exercise.id);
  if (!usage) return null;
  const plans = [...usage.usedIn].sort((a, b) => a.localeCompare(b, 'pl', { numeric: true }));
  return (
    <Dialog label="Zarchiwizować ćwiczenie?" className="window" role="alertdialog" onClose={onClose}>
      <h2>Zarchiwizować ćwiczenie?</h2>
      <p className="muted">
        <strong>{exercise.name}</strong> zniknie z listy{plans.length > 0 && ` i z planów: ${plans.join(', ')}`}. Historia i rekordy zostaną.
      </p>
      <div className="row even">
        <button className="btn secondary cancel" onClick={onClose}>
          Anuluj
        </button>
        <button className="btn danger-btn" onClick={onArchive}>
          Archiwizuj
        </button>
      </div>
    </Dialog>
  );
}

/** An archived exercise: back to the list, or, if it was never done, deleted for good (asks again). */
export function RestoreExercise({
  exercise,
  onRestore,
  onDelete,
  onClose,
}: {
  exercise: Exercise;
  onRestore: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const usage = useExerciseUsage(exercise.id);
  const [deleting, setDeleting] = useState(false);
  if (!usage) return null;
  if (deleting)
    return (
      <Dialog key="delete" label="Usunąć na zawsze?" className="window" role="alertdialog" onClose={onClose}>
        <h2>Usunąć na zawsze?</h2>
        <p className="muted">
          <strong>{exercise.name}</strong> nie ma historii. Tego nie da się cofnąć.
        </p>
        <div className="row even">
          <button className="btn secondary cancel" onClick={() => setDeleting(false)}>
            Anuluj
          </button>
          <button className="btn danger-btn" onClick={onDelete}>
            Usuń
          </button>
        </div>
      </Dialog>
    );
  return (
    <Dialog key="restore" label="Przywrócić ćwiczenie?" className="window" onClose={onClose}>
      <h2>Przywrócić ćwiczenie?</h2>
      <p className="muted">
        <strong>{exercise.name}</strong> wróci na listę ćwiczeń. Do planów dodasz je ręcznie.
      </p>
      <div className="row even">
        <button className="btn secondary cancel" onClick={onClose}>
          Anuluj
        </button>
        <button className="btn" onClick={onRestore}>
          Przywróć
        </button>
      </div>
      {!usage.hasHistory && (
        <button className="btn quiet danger-text" onClick={() => setDeleting(true)}>
          Usuń na zawsze
        </button>
      )}
    </Dialog>
  );
}
