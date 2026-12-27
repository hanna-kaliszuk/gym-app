import { useState } from 'react';
import { usePlanTimes, type Plan } from '../../../core';
import { StatusCard } from '../../components';
import { formatWeekdays } from '../../format';
import { PlanDaysWindow } from '../plan/PlanDaysWindow';

/** Training days = days assigned to plans (spec §4 Ustawienia: "dni treningowe"). */
export function TrainingDays({ onImport }: { onImport: () => void }) {
  const plans = usePlanTimes();
  const [editing, setEditing] = useState<Plan | null>(null);
  if (!plans) return null;

  if (plans.length === 0)
    return (
      <>
        <StatusCard title="Nie masz jeszcze planu">Dodaj go w zakładce Plany albo wczytaj z pliku.</StatusCard>
        <button className="btn raised" onClick={onImport}>
          Plan z pliku .md
        </button>
      </>
    );

  const edited = plans.find((p) => p.plan.id === editing?.id);
  return (
    <>
      <p className="muted page-intro">Wybierz, w które dni robisz który plan.</p>
      <ul className="list surface-list link-list">
        {plans.map(({ plan, time }) => (
          <li key={plan.id} className="tap-row">
            <button onClick={() => setEditing(plan)}>
              <span className="activity-name">
                {plan.name}
                <span className="muted small">{formatWeekdays(plan.weekdays)}</span>
              </span>
              <span className="activity-time"> ok. {time.minutes} min</span>
            </button>
          </li>
        ))}
      </ul>
      {edited && <PlanDaysWindow plan={edited.plan} time={edited.time} onClose={() => setEditing(null)} />}
    </>
  );
}
