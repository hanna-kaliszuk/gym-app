import { useState } from 'react';
import { plural, setPlanWeekdays, type Plan, type PlanTime, type Weekday } from '../../../core';
import { Dialog, WeekdayChips } from '../../components';
import { planTitle } from '../../format';

/** Days of one plan (several or none) and how long it takes, which is worked out by the app. */
export function PlanDaysWindow({ plan, time, onClose }: { plan: Plan; time: PlanTime; onClose: () => void }) {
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
    <Dialog label={`Dni planu ${plan.name}`} className="window" onClose={onClose}>
      <h2>{planTitle(plan.name)}</h2>
      <WeekdayChips value={weekdays} onChange={setWeekdays} />
      <p className="muted">
        Trwa ok. {time.minutes} min.{' '}
        {time.workouts === 0
          ? 'Po pierwszym pełnym treningu czas policzy się sam.'
          : `Czas z ${time.workouts === 1 ? 'ostatniego' : `${time.workouts} ostatnich`} ${plural(time.workouts, 'treningu', 'treningów', 'treningów')}.`}
      </p>
      {error && (
        <p className="error small" role="alert">
          {error}
        </p>
      )}
      <div className="row">
        <button className="btn secondary cancel" onClick={onClose}>
          Anuluj
        </button>
        <button className="btn" onClick={() => void save()}>
          Zapisz
        </button>
      </div>
    </Dialog>
  );
}
