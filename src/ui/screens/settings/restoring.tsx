import { restoreActivity, restoreExercise, restorePlan, type Activity, type Exercise, type Plan } from '../../../core';
import { Dialog } from '../../components';
import { formatWeekdays } from '../../format';
import type { ReactNode } from 'react';
import { T } from '../../texts';

/** One archived thing on its way back: what the question says, and what „Przywróć” does. */
export interface Restoring {
  id: string;
  name: string;
  title: string;
  /** What will happen; `name` = the name as it is shown in the sentence. */
  text: (name: ReactNode) => ReactNode;
  run: () => Promise<void>;
}

export const restoringPlan = ({ id, name, weekdays }: Plan): Restoring => ({
  id,
  name,
  title: T.archive.askRestorePlan,
  text: (shown) => (weekdays.length > 0 ? T.archive.planBack(shown, formatWeekdays(weekdays)) : T.archive.planBackNoDay(shown)),
  run: () => restorePlan(id),
});

export const restoringExercise = ({ id, name }: Exercise): Restoring => ({
  id,
  name,
  title: T.archive.askRestoreExercise,
  text: T.archive.exerciseBack,
  run: () => restoreExercise(id),
});

export const restoringActivity = ({ id, name, weekdays }: Activity): Restoring => ({
  id,
  name,
  title: T.archive.askRestoreActivity,
  text: (shown) => T.archive.activityBack(shown, formatWeekdays(weekdays)),
  run: () => restoreActivity(id),
});

export function RestoreQuestion({ what, onRestore, onClose }: { what: Restoring; onRestore: () => void; onClose: () => void }) {
  return (
    <Dialog label={what.title} className="window" role="alertdialog" onClose={onClose}>
      <h2>{what.title}</h2>
      <p className="muted">
        {what.text(<strong>{what.name}</strong>)}
      </p>
      <div className="row even">
        <button className="btn secondary cancel" onClick={onClose}>
          {T.common.cancel}
        </button>
        <button className="btn" onClick={onRestore}>
          {T.common.restore}
        </button>
      </div>
    </Dialog>
  );
}
