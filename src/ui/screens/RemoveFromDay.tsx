import type { ReactNode } from 'react';
import { WEEKDAY_NAMES, type Activity, type Weekday } from '../../core';
import { Dialog } from '../components';

/** "ze środy": the day something is taken off. The two words stay in one line. */
export const FROM_DAY = ['z\u00a0poniedziałku', 'z\u00a0wtorku', 'ze\u00a0środy', 'z\u00a0czwartku', 'z\u00a0piątku', 'z\u00a0soboty', 'z\u00a0niedzieli'] as const;

/** The days left without this one: "wtorek, piątek". */
export const otherDays = (days: Weekday[], day: Weekday): string =>
  days
    .filter((d) => d !== day)
    .map((d) => WEEKDAY_NAMES[d])
    .join(', ');

/** The question before taking an activity off this day. */
export function RemoveActivity({ activity, day, onRemove, onClose }: { activity: Activity; day: Weekday; onRemove: () => void; onClose: () => void }) {
  const others = otherDays(activity.weekdays, day);
  return (
    <RemoveFromDay title={`Usunąć „${activity.name}” ${FROM_DAY[day]}?`} onRemove={onRemove} onClose={onClose}>
      {others === '' ? (
        <>
          To jej jedyny dzień, więc aktywność zniknie całkiem. To, co już odhaczone, zostanie w{'\u00a0'}historii.
          <br />
          <strong>Tej operacji nie da się cofnąć!</strong>
        </>
      ) : (
        `Aktywność zniknie tylko ${FROM_DAY[day]}. Zostaje: ${others}.`
      )}
    </RemoveFromDay>
  );
}

/** The question before taking something off this day; the text says what stays. */
export function RemoveFromDay({ title, confirm = 'Usuń', onRemove, onClose, children }: { title: string; confirm?: string; onRemove: () => void; onClose: () => void; children: ReactNode }) {
  return (
    <Dialog label={title} className="window" role="alertdialog" onClose={onClose}>
      <h2>{title}</h2>
      <p className="muted">{children}</p>
      <div className="row even">
        <button className="btn" onClick={onClose}>
          Anuluj
        </button>
        <button className="btn secondary neutral" onClick={onRemove}>
          {confirm}
        </button>
      </div>
    </Dialog>
  );
}

/** Going back with something typed in and not saved; the text says what would be lost. */
export function LeaveUnsaved({ onLeave, onClose, children }: { onLeave: () => void; onClose: () => void; children: ReactNode }) {
  const title = 'Wyjść bez zapisywania?';
  return (
    <Dialog label={title} className="window" role="alertdialog" onClose={onClose}>
      <h2>{title}</h2>
      <p className="muted">{children}</p>
      <div className="row even">
        <button className="btn" onClick={onClose}>
          Zostań
        </button>
        <button className="btn secondary neutral" onClick={onLeave}>
          Wyjdź
        </button>
      </div>
    </Dialog>
  );
}
