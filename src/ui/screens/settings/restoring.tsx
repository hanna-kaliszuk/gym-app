import { restoreActivity, restoreExercise, restorePlan, type Activity, type Exercise, type Plan } from '../../../core';
import { Dialog } from '../../components';
import { formatWeekdays } from '../../format';

/** One archived thing on its way back: what the question says, and what „Przywróć” does. */
export interface Restoring {
  id: string;
  name: string;
  title: string;
  /** After the name. */
  text: string;
  run: () => Promise<void>;
}

export const restoringPlan = ({ id, name, weekdays }: Plan): Restoring => ({
  id,
  name,
  title: 'Przywrócić plan?',
  text: weekdays.length > 0 ? `wróci na listę planów i\u00a0na swoje dni: ${formatWeekdays(weekdays)}.` : 'wróci na listę planów, bez dnia.',
  run: () => restorePlan(id),
});

export const restoringExercise = ({ id, name }: Exercise): Restoring => ({
  id,
  name,
  title: 'Przywrócić ćwiczenie?',
  text: 'wróci jedynie do listy ćwiczeń. Jeżeli chcesz dodać je do jakiegoś planu, musisz zrobić to ręcznie.',
  run: () => restoreExercise(id),
});

export const restoringActivity = ({ id, name, weekdays }: Activity): Restoring => ({
  id,
  name,
  title: 'Przywrócić aktywność?',
  text: `wróci na swoje dni: ${formatWeekdays(weekdays)}.`,
  run: () => restoreActivity(id),
});

export function RestoreQuestion({ what, onRestore, onClose }: { what: Restoring; onRestore: () => void; onClose: () => void }) {
  return (
    <Dialog label={what.title} className="window" role="alertdialog" onClose={onClose}>
      <h2>{what.title}</h2>
      <p className="muted">
        <strong>{what.name}</strong> {what.text}
      </p>
      <div className="row even">
        <button className="btn secondary cancel" onClick={onClose}>
          Anuluj
        </button>
        <button className="btn" onClick={onRestore}>
          Przywróć
        </button>
      </div>
    </Dialog>
  );
}
