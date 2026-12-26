import { useState } from 'react';
import { setPlanWeekday, usePlans, WEEKDAY_NAMES, type Plan, type Weekday } from '../../../core';
import { WeekdaySelect } from '../../components';

/** Training days = days assigned to plans (spec §4 Ustawienia: "dni treningowe"). Saved at once. */
export function TrainingDays() {
  const plans = usePlans();
  const [msg, setMsg] = useState<{ error: boolean; text: string } | null>(null);
  // Changed after a failed save, to show the stored days again.
  const [failures, setFailures] = useState(0);
  if (!plans) return null;

  async function save(plan: Plan, day: Weekday | null) {
    try {
      await setPlanWeekday(plan.id, day);
      setMsg({ error: false, text: `Zapisano: ${plan.name} – ${day === null ? 'bez dnia' : WEEKDAY_NAMES[day]}.` });
    } catch {
      setFailures((n) => n + 1);
      setMsg({ error: true, text: `Nie udało się zapisać dnia planu ${plan.name}. Spróbuj jeszcze raz.` });
    }
  }

  if (plans.length === 0)
    return (
      <div className="card">
        <p className="muted">Najpierw dodaj plan w zakładce Plan albo zaimportuj go z pliku.</p>
      </div>
    );

  return (
    <div className="card">
      <p className="muted small">Wybierz, w które dni robisz który plan.</p>
      {plans
        .slice()
        .sort((a, b) => (a.weekday ?? 9) - (b.weekday ?? 9) || a.name.localeCompare(b.name))
        .map((p) => (
          <WeekdaySelect
            key={`${p.id}-${failures}`}
            label={p.name}
            value={p.weekday}
            onChange={(d) => void save(p, d)}
            className="day-row"
            ariaLabel={`Dzień planu ${p.name}`}
            noneLabel="bez dnia"
          />
        ))}
      {/* Always there, so that nothing moves when a message appears. */}
      <p className={`save-state small ${msg?.error ? 'error' : ''}`} role="status">
        {msg && !msg.error && <span aria-hidden="true">✓ </span>}
        {msg?.text}
      </p>
    </div>
  );
}
