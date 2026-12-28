import { useState } from 'react';
import { addOneOffActivity, deleteActivity, saveActivity, type Activity, type ActivityInput, type Weekday } from '../../core';
import { Dialog, TrashIcon, WeekdayChips } from '../components';
import { useLeavingRow } from '../SwipeRow';
import { FROM_DAY, RemoveActivity } from './RemoveFromDay';

/** Deleting an activity: its row folds up (`leaving` = its id), then it is gone. Ask first (DeleteActivity). */
export function useDeleteActivity() {
  const { leaving, leave, error } = useLeavingRow();
  const remove = ({ id }: Activity) => leave(id, () => deleteActivity(id), 'Nie udało się usunąć. Spróbuj jeszcze raz.');
  return { leaving, remove, error };
}

/** The question before deleting. */
export function DeleteActivity({ activity, onDelete, onClose }: { activity: Activity; onDelete: () => void; onClose: () => void }) {
  return (
    <Dialog label="Czy chcesz usunąć aktywność?" className="window" role="alertdialog" onClose={onClose}>
      <h2>Czy chcesz usunąć aktywność?</h2>
      <p className="muted">
        <strong>{activity.name}</strong>{' '}
        {activity.onceOn ? 'zniknie z dzisiejszej listy.' : 'zniknie ze wszystkich dni. To, co już odhaczone, zostanie w historii.'}
      </p>
      <div className="row even">
        <button className="btn secondary cancel" onClick={onClose}>
          Anuluj
        </button>
        <button className="btn danger-btn" onClick={onDelete}>
          Usuń
        </button>
      </div>
    </Dialog>
  );
}

/**
 * A new activity or an existing one. `today`: opened from „Dziś”, where a new one can also be only
 * for today (ticked off at once). `day`: opened from the page of this
 * day: a new one has it chosen, an existing one is deleted only from it. `onDelete`: called after the
 * question.
 */
export function ActivityForm({
  activity,
  today = false,
  day,
  onDelete,
  onClose,
}: {
  activity?: Activity;
  today?: boolean;
  day?: Weekday;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(activity?.name ?? '');
  const [duration, setDuration] = useState(activity?.durationMin ? String(activity.durationMin) : '');
  const [weekdays, setWeekdays] = useState<Weekday[]>(activity?.weekdays ?? (day === undefined ? [] : [day]));
  const [once, setOnce] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const title = activity ? 'Edytuj aktywność' : 'Nowa aktywność';

  async function save() {
    setSaving(true); // a double tap must not add it twice
    const input: Omit<ActivityInput, 'weekdays'> = { name, ...(duration.trim() === '' ? {} : { durationMin: Number(duration) }) };
    try {
      const err = await (once ? addOneOffActivity(input) : saveActivity({ ...input, weekdays }, activity?.id));
      if (!err) return onClose();
      setError(err);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się zapisać');
    }
    setSaving(false);
  }

  if (activity && onDelete && deleting) {
    const back = () => setDeleting(false);
    return day === undefined ? (
      <DeleteActivity activity={activity} onDelete={onDelete} onClose={back} />
    ) : (
      <RemoveActivity activity={activity} day={day} onRemove={onDelete} onClose={back} />
    );
  }

  const kind = (value: boolean, label: string) => (
    <button
      role="radio"
      aria-checked={once === value}
      onClick={() => {
        setOnce(value);
        setError(null);
      }}
    >
      {label}
    </button>
  );

  return (
    // A tap outside does not close it: nothing typed is lost.
    <Dialog label={title} className="window" tapOutside={false} onClose={onClose}>
      <h2>{title}</h2>
      <div className="surface-fields">
        <label>
          <span>Nazwa</span>
          <input placeholder="np. Tenis" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          <span>Czas</span>
          <input
            aria-label="Czas (min)"
            inputMode="numeric"
            placeholder="opcjonalnie"
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
          />
          <span className="unit">min</span>
        </label>
      </div>
      {/* Opened from one day, it could look as if the changes were only for that day. */}
      {activity && day !== undefined && activity.weekdays.length > 1 && (
        <p className="muted small">Nazwa i{'\u00a0'}czas są wspólne dla wszystkich dni.</p>
      )}
      {today ? (
        <div className="kinds" role="radiogroup" aria-label="Kiedy">
          {kind(true, 'Tylko dziś')}
          {kind(false, 'W wybrane dni')}
        </div>
      ) : (
        <h3>Dni</h3>
      )}
      {!once && <WeekdayChips value={weekdays} onChange={setWeekdays} />}
      {today && <p className="muted small">{once ? 'Od razu odhaczona, bez stałych dni.' : 'Co tydzień w te dni.'}</p>}
      {error && (
        <p className="error small" role="alert">
          {error}
        </p>
      )}
      <div className="row">
        <button className="btn secondary cancel" onClick={onClose}>
          Anuluj
        </button>
        <button className="btn" disabled={saving} onClick={() => void save()}>
          {activity ? 'Zapisz' : 'Dodaj'}
        </button>
      </div>
      {onDelete && (
        <button className="btn quiet danger-text with-icon" onClick={() => setDeleting(true)}>
          <TrashIcon />
          {day === undefined ? 'Usuń aktywność' : `Usuń ${FROM_DAY[day]}`}
        </button>
      )}
    </Dialog>
  );
}
