import { useExerciseUsage, type Exercise } from '../../../core';
import { Dialog } from '../../components';
import { T } from '../../texts';

/** The question before archiving: also from which plans the exercise disappears. */
export function ArchiveExercise({ exercise, onArchive, onClose }: { exercise: Exercise; onArchive: () => void; onClose: () => void }) {
  const usage = useExerciseUsage(exercise.id);
  if (!usage) return null;
  return (
    <Dialog label={T.exercise.askArchive} className="window" role="alertdialog" onClose={onClose}>
      <h2>{T.exercise.askArchive}</h2>
      <p className="muted">
        {T.exercise.archived(<strong>{exercise.name}</strong>, usage.usedIn)}
      </p>
      <div className="row even">
        <button className="btn secondary cancel" onClick={onClose}>
          {T.common.cancel}
        </button>
        <button className="btn" onClick={onArchive}>
          {T.common.archive}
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
      <Dialog key="wait" label={T.exercise.cannotDelete} className="window" role="alertdialog" onClose={onClose}>
        <h2>{T.exercise.cannotDelete}</h2>
        <p className="muted">
          {T.exercise.inWorkout(<strong>{exercise.name}</strong>)}
        </p>
        <button className="btn secondary cancel only" onClick={onClose}>
          {T.common.close}
        </button>
      </Dialog>
    );
  const title = usage.hasHistory ? T.exercise.askDeleteWithData : T.exercise.askDelete;
  return (
    <Dialog key="ask" label={title} className="window" role="alertdialog" onClose={onClose}>
      <h2>{title}</h2>
      <p className="muted">
        {exercise.archived ? T.exercise.gone(<strong>{exercise.name}</strong>) : T.exercise.goneFromList(<strong>{exercise.name}</strong>, usage.usedIn)}{' '}
        {usage.hasHistory && T.exercise.dataGone}
        <br />
        <strong>{T.common.noUndo}</strong>
      </p>
      <div className="row even">
        <button className="btn" onClick={onClose}>
          {T.common.cancel}
        </button>
        <button className="btn secondary neutral" onClick={onDelete}>
          {T.common.remove}
        </button>
      </div>
    </Dialog>
  );
}
