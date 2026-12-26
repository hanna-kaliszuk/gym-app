import { useState } from 'react';
import { plural, setPlanWeekdays, type Plan, type PlanTime, type Weekday } from '../../../core';
import { Dialog, WeekdayChips } from '../../components';

/** Days of one plan (several or none) and how long it takes, which is worked out by the app. */
export function PlanDaysSheet({ plan, time, onClose }: { plan: Plan; time: PlanTime; onClose: () => void }) {
  const [weekdays, setWeekdays] = useState<Weekday[]>(plan.weekdays);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    try {
      await setPlanWeekdays(plan.id, weekdays);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się zapisać');
    }
  }

  return (
    <Dialog label={`Dni planu ${plan.name}`} className="sheet" onClose={onClose}>
      <div className="form">
        <h2>{plan.name}</h2>
        <div className="field">
          <span>Dni</span>
          <WeekdayChips value={weekdays} onChange={setWeekdays} />
        </div>
        <div className="field">
          <span>Czas</span>
          ok. {time.minutes} min
          <div className="muted small">
            {time.workouts === 0
              ? 'Domyślnie. Po pierwszym pełnym treningu policzy się sam.'
              : `Na podstawie ${time.workouts === 1 ? 'ostatniego' : `${time.workouts} ostatnich`} ${plural(time.workouts, 'treningu', 'treningów', 'treningów')}.`}
          </div>
        </div>
        {error && (
          <p className="error small" role="alert">
            {error}
          </p>
        )}
        <div className="row">
          <button className="btn" onClick={save}>
            Zapisz
          </button>
          <button className="btn secondary" onClick={onClose}>
            Anuluj
          </button>
        </div>
      </div>
    </Dialog>
  );
}
