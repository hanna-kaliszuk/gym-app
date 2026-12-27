import { useState } from 'react';
import { usePlanTimes, type Plan } from '../../../core';
import { ListRow } from '../../components';
import { formatWeekdays } from '../../format';
import { PlanDaysSheet } from '../plan/PlanDaysSheet';

/** Training days = days assigned to plans (spec §4 Ustawienia: "dni treningowe"). */
export function TrainingDays() {
  const plans = usePlanTimes();
  const [editing, setEditing] = useState<Plan | null>(null);
  if (!plans) return null;

  if (plans.length === 0)
    return (
      <div className="card">
        <p className="muted">Najpierw dodaj plan w zakładce Plany albo zaimportuj go z pliku.</p>
      </div>
    );

  const edited = plans.find((p) => p.plan.id === editing?.id);
  return (
    <div className="card">
      <p className="muted small">Wybierz, w które dni robisz który plan.</p>
      <ul className="list">
        {plans.map(({ plan, time }) => (
          <ListRow key={plan.id} onClick={() => setEditing(plan)}>
            <strong>{plan.name}</strong> <span className="muted">(ok. {time.minutes} min)</span>
            <br />
            <span className="muted small">{formatWeekdays(plan.weekdays)}</span>
          </ListRow>
        ))}
      </ul>
      {edited && <PlanDaysSheet plan={edited.plan} time={edited.time} onClose={() => setEditing(null)} />}
    </div>
  );
}
