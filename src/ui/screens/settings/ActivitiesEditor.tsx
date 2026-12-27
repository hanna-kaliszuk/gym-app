import { useState } from 'react';
import { archiveActivity, saveActivity, useActivities, type Activity, type ActivityInput, type Weekday } from '../../../core';
import { Dialog, ListRow, WeekdayChips } from '../../components';
import { formatWeekdays } from '../../format';

/** Activities to tick off (spec §9): no timer, editable, user's own can be added. */
export function ActivitiesEditor() {
  const activities = useActivities();
  const [editing, setEditing] = useState<Activity | 'new' | null>(null);
  if (!activities) return null;

  return (
    <div className="card">
      <p className="muted small">Do odhaczania na ekranie Trening, bez timera.</p>
      {activities.length > 0 && (
        <ul className="list">
          {activities.map((a) => (
            <ListRow key={a.id} onClick={() => setEditing(a)}>
              <strong>{a.name}</strong>
              {a.durationMin ? <span className="muted"> ({a.durationMin} min)</span> : null}
              <br />
              <span className="muted small">{formatWeekdays(a.weekdays)}</span>
            </ListRow>
          ))}
        </ul>
      )}
      <button className="btn secondary" onClick={() => setEditing('new')}>
        + Dodaj aktywność
      </button>
      {editing && <ActivitySheet {...(editing === 'new' ? {} : { activity: editing })} onClose={() => setEditing(null)} />}
    </div>
  );
}

/** New or existing activity, in a sheet (also opened from the Trening screen). The question about deleting takes the form's place. */
export function ActivitySheet({ activity, onClose }: { activity?: Activity; onClose: () => void }) {
  const [name, setName] = useState(activity?.name ?? '');
  const [weekdays, setWeekdays] = useState<Weekday[]>(activity?.weekdays ?? []);
  const [duration, setDuration] = useState(activity?.durationMin ? String(activity.durationMin) : '');
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const title = activity ? 'Edytuj aktywność' : 'Nowa aktywność';

  async function save() {
    const d = duration.trim() === '' ? undefined : Number(duration);
    const input: ActivityInput = { name, weekdays, ...(d !== undefined ? { durationMin: d } : {}) };
    try {
      const err = await saveActivity(input, activity?.id);
      if (err) return setError(err);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się zapisać');
    }
  }

  async function remove() {
    try {
      await archiveActivity(activity!.id);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się usunąć');
      setDeleting(false);
    }
  }

  return (
    <Dialog label={title} className="sheet" onClose={onClose}>
      {deleting && activity ? (
        <>
          <h2>Usunąć „{activity.name}”?</h2>
          <p>Aktywność zniknie z harmonogramu. Odhaczone dni zostaną w historii.</p>
          <button className="btn danger-btn" onClick={remove}>
            Usuń
          </button>
          <button className="btn secondary" onClick={() => setDeleting(false)}>
            Wróć
          </button>
        </>
      ) : (
        <div className="form">
          <h2>{title}</h2>
          <label className="field">
            <span>Nazwa</span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <div className="field">
            <span>Dni</span>
            <WeekdayChips value={weekdays} onChange={setWeekdays} />
          </div>
          <label className="field">
            <span>Czas (min)</span>
            <input className="input" inputMode="numeric" placeholder="opcjonalnie" value={duration} onChange={(e) => setDuration(e.target.value)} />
          </label>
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
          {activity && (
            <button className="btn quiet danger-text" onClick={() => setDeleting(true)}>
              Usuń aktywność
            </button>
          )}
        </div>
      )}
    </Dialog>
  );
}
