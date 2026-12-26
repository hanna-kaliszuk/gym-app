import { useState } from 'react';
import {
  archiveActivity,
  saveActivity,
  setPlanWeekday,
  useActivities,
  usePlans,
  type Activity,
  type ActivityInput,
  type Weekday,
} from '../../../core';
import { ConfirmButton, WEEKDAY_SHORT, WeekdayChips, WeekdaySelect } from '../../components';

/** Activities to tick off (spec §9): no timer, editable, user's own can be added. */
export function ActivitiesEditor() {
  const activities = useActivities();
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  if (!activities) return null;

  return (
    <div className="card">
      <h2>Aktywności</h2>
      <p className="muted small">Do odhaczania na ekranie Trening, bez timera.</p>
      <ul className="list">
        {activities.map((a) =>
          editing === a.id ? (
            <li key={a.id} style={{ display: 'block' }}>
              <ActivityForm activity={a} onDone={() => setEditing(null)} />
            </li>
          ) : (
            <li key={a.id}>
              <span>
                {a.name}
                {a.durationMin ? <span className="muted"> ({a.durationMin} min)</span> : null}
                <br />
                <span className="muted small">{a.weekdays.map((d) => WEEKDAY_SHORT[d]).join(', ')}</span>
              </span>
              <button className="link" onClick={() => setEditing(a.id)}>
                Edytuj
              </button>
            </li>
          ),
        )}
      </ul>
      {editing === 'new' ? (
        <ActivityForm onDone={() => setEditing(null)} />
      ) : (
        <button className="btn secondary" onClick={() => setEditing('new')}>
          + Dodaj aktywność
        </button>
      )}
    </div>
  );
}

function ActivityForm({ activity, onDone }: { activity?: Activity; onDone: () => void }) {
  const [name, setName] = useState(activity?.name ?? '');
  const [weekdays, setWeekdays] = useState<Weekday[]>(activity?.weekdays ?? []);
  const [duration, setDuration] = useState(activity?.durationMin ? String(activity.durationMin) : '');
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const d = duration.trim() === '' ? undefined : Number(duration);
    const input: ActivityInput = { name, weekdays, ...(d !== undefined ? { durationMin: d } : {}) };
    try {
      const err = await saveActivity(input, activity?.id);
      if (err) return setError(err);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Błąd');
    }
  }

  return (
    <div className="form sub-form">
      <label className="field">
        <span>Nazwa</span>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus={!activity} />
      </label>
      <div className="field">
        <span>Dni</span>
        <WeekdayChips value={weekdays} onChange={setWeekdays} />
      </div>
      <label className="field">
        <span>Czas (min)</span>
        <input className="input" inputMode="numeric" placeholder="opcjonalnie" value={duration} onChange={(e) => setDuration(e.target.value)} />
      </label>
      {error && <p className="error small">{error}</p>}
      <div className="row">
        <button className="btn" onClick={save}>
          Zapisz
        </button>
        <button className="btn secondary" onClick={onDone}>
          Anuluj
        </button>
      </div>
      {activity && (
        <ConfirmButton
          label="Usuń aktywność"
          confirmLabel="Usuń"
          question={<>Usunąć „{activity.name}” z harmonogramu? Odhaczone dni zostaną w historii.</>}
          onConfirm={async () => {
            await archiveActivity(activity.id);
            onDone();
          }}
        />
      )}
    </div>
  );
}

/** Training days = days assigned to plans (spec §4 Ustawienia: "dni treningowe"). */
export function TrainingDays() {
  const plans = usePlans();
  if (!plans) return null;
  return (
    <div className="card">
      <h2>Dni treningowe</h2>
      {plans.length === 0 ? (
        <p className="muted small">Najpierw dodaj albo zaimportuj plan.</p>
      ) : (
        <>
          <p className="muted small">Plany z dniem tworzą kolejkę w kolejności dni tygodnia.</p>
          {plans
            .slice()
            .sort((a, b) => (a.weekday ?? 9) - (b.weekday ?? 9) || a.name.localeCompare(b.name))
            .map((p) => (
              <WeekdaySelect
                key={p.id}
                label={p.name}
                value={p.weekday}
                onChange={(d) => void setPlanWeekday(p.id, d)}
                className="day-row"
                ariaLabel={`Dzień planu ${p.name}`}
                noneLabel="bez dnia"
              />
            ))}
        </>
      )}
    </div>
  );
}
