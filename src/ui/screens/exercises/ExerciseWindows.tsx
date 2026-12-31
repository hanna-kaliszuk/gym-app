import { useExerciseUsage, type Exercise } from '../../../core';
import { Dialog } from '../../components';

/** " i z planów: Dół, Góra", or nothing. */
const fromPlans = (names: string[]): string =>
  names.length === 0 ? '' : ` i z planów: ${[...names].sort((a, b) => a.localeCompare(b, 'pl', { numeric: true })).join(', ')}`;

/** The question before archiving: also from which plans the exercise disappears. */
export function ArchiveExercise({ exercise, onArchive, onClose }: { exercise: Exercise; onArchive: () => void; onClose: () => void }) {
  const usage = useExerciseUsage(exercise.id);
  if (!usage) return null;
  return (
    <Dialog label="Zarchiwizować ćwiczenie?" className="window" role="alertdialog" onClose={onClose}>
      <h2>Zarchiwizować ćwiczenie?</h2>
      <p className="muted">
        <strong>{exercise.name}</strong> zniknie z listy{fromPlans(usage.usedIn)}. Historia i rekordy zostaną, a ćwiczenie przywrócisz z Archiwum.
      </p>
      <div className="row even">
        <button className="btn secondary cancel" onClick={onClose}>
          Anuluj
        </button>
        <button className="btn" onClick={onArchive}>
          Archiwizuj
        </button>
      </div>
    </Dialog>
  );
}

/** The question before deleting for good: with history, all of it goes too. Not during a workout with it. */
export function DeleteExercise({ exercise, onDelete, onClose }: { exercise: Exercise; onDelete: () => void; onClose: () => void }) {
  const usage = useExerciseUsage(exercise.id);
  if (!usage) return null;
  if (usage.inActiveWorkout)
    return (
      <Dialog key="wait" label="Teraz nie można usunąć" className="window" role="alertdialog" onClose={onClose}>
        <h2>Teraz nie można usunąć</h2>
        <p className="muted">
          <strong>{exercise.name}</strong> jest w trwającym treningu. Usuniesz je po jego zakończeniu.
        </p>
        <button className="btn secondary cancel only" onClick={onClose}>
          Zamknij
        </button>
      </Dialog>
    );
  const title = usage.hasHistory ? 'Usunąć ćwiczenie i\u00a0jego dane?' : 'Usunąć ćwiczenie?';
  return (
    <Dialog key="ask" label={title} className="window" role="alertdialog" onClose={onClose}>
      <h2>{title}</h2>
      <p className="muted">
        <strong>{exercise.name}</strong> zniknie na zawsze{exercise.archived ? '' : ` z listy${fromPlans(usage.usedIn)}`}.{' '}
        {usage.hasHistory && 'Usunięte zostaną też wszystkie jego dane: serie, historia i\u00a0rekordy. '}
        <br />
        <strong>Tej operacji nie da się cofnąć!</strong>
      </p>
      <div className="row even">
        <button className="btn" onClick={onClose}>
          Anuluj
        </button>
        <button className="btn secondary neutral" onClick={onDelete}>
          Usuń
        </button>
      </div>
    </Dialog>
  );
}
