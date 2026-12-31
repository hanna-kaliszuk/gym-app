import { useState } from 'react';
import { plural, sortedDays, type PlanTime, type Weekday } from '../../../core';
import { Dialog, WeekdayChips } from '../../components';

/** Days of one plan (several or none) and how long it takes, which is worked out by the app. */
export function PlanDaysWindow({
  weekdays: before,
  time,
  onSave,
  onClose,
}: {
  weekdays: Weekday[];
  time: PlanTime;
  onSave: (weekdays: Weekday[]) => void;
  onClose: () => void;
}) {
  const [weekdays, setWeekdays] = useState(before);

  return (
    <Dialog label="Dni treningowe" className="window" onClose={onClose}>
      <h2>Dni treningowe</h2>
      <WeekdayChips value={weekdays} onChange={setWeekdays} />
      <p className="muted">
        {time.minutes !== null && `Trwa ok. ${time.minutes} min. `}
        {time.minutes === null
          ? 'Po pierwszym pełnym treningu czas policzy się sam.'
          : `Czas z ${time.workouts === 1 ? 'ostatniego' : `${time.workouts} ostatnich`} ${plural(time.workouts, 'treningu', 'treningów', 'treningów')}.`}
      </p>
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
