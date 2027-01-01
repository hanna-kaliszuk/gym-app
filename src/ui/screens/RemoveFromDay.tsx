import type { ReactNode } from 'react';
import { WEEKDAY_NAMES, type Activity, type Weekday } from '../../core';
import { Dialog } from '../components';
import { T } from '../texts';

/** "ze środy": the day something is taken off. The two words stay in one line. */
export const FROM_DAY = T.dates.fromWeekday;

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
    <RemoveFromDay title={T.activity.askRemoveFrom(activity.name, FROM_DAY[day])} onRemove={onRemove} onClose={onClose}>
      {others === '' ? (
        <>
          {T.activity.onlyDay}
          <br />
          <strong>{T.common.noUndo}</strong>
        </>
      ) : (
        T.activity.otherDaysStay(FROM_DAY[day], others)
      )}
    </RemoveFromDay>
  );
}

/** The question before taking something off this day; the text says what stays. */
export function RemoveFromDay({ title, confirm = T.common.remove, onRemove, onClose, children }: { title: string; confirm?: string; onRemove: () => void; onClose: () => void; children: ReactNode }) {
  return (
    <Dialog label={title} className="window" role="alertdialog" onClose={onClose}>
      <h2>{title}</h2>
      <p className="muted">{children}</p>
      <div className="row even">
        <button className="btn" onClick={onClose}>
          {T.common.cancel}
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
  const title = T.leave.title;
  return (
    <Dialog label={title} className="window" role="alertdialog" onClose={onClose}>
      <h2>{title}</h2>
      <p className="muted">{children}</p>
      <div className="row even">
        <button className="btn" onClick={onClose}>
          {T.leave.stay}
        </button>
        <button className="btn secondary neutral" onClick={onLeave}>
          {T.leave.leave}
        </button>
      </div>
    </Dialog>
  );
}
