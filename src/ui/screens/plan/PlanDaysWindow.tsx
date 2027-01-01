import { useState } from 'react';
import { sortedDays, type Weekday } from '../../../core';
import { Dialog, WeekdayChips } from '../../components';
import { T } from '../../texts';

/** Days of one plan: several or none. */
export function PlanDaysWindow({
  weekdays: before,
  onSave,
  onClose,
}: {
  weekdays: Weekday[];
  onSave: (weekdays: Weekday[]) => void;
  onClose: () => void;
}) {
  const [weekdays, setWeekdays] = useState(before);

  return (
    <Dialog label={T.plan.trainingDays} className="window" onClose={onClose}>
      <h2>{T.plan.trainingDays}</h2>
      <WeekdayChips value={weekdays} onChange={setWeekdays} />
      <div className="row">
        <button className="btn secondary cancel" onClick={onClose}>
          {T.common.cancel}
        </button>
        <button className="btn" onClick={() => onSave(sortedDays(weekdays))}>
          {T.common.ok}
        </button>
      </div>
    </Dialog>
  );
}
