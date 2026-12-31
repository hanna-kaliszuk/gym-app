import { useState } from 'react';
import { sortedDays, type Weekday } from '../../../core';
import { Dialog, WeekdayChips } from '../../components';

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
    <Dialog label="Dni treningowe" className="window" onClose={onClose}>
      <h2>Dni treningowe</h2>
      <WeekdayChips value={weekdays} onChange={setWeekdays} />
      <div className="row">
        <button className="btn secondary cancel" onClick={onClose}>
          Anuluj
        </button>
        <button className="btn" onClick={() => onSave(sortedDays(weekdays))}>
          OK
        </button>
      </div>
    </Dialog>
  );
}
