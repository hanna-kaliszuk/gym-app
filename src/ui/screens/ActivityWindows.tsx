import { useState } from 'react';
import { addOneOffActivity, archiveActivity, deleteActivity, saveActivity, type Activity, type ActivityInput, type Weekday } from '../../core';
import { BoxIcon, Dialog, TextField, TrashIcon, WeekdayChips } from '../components';
import { useLeavingRow } from '../SwipeRow';
import { FROM_DAY, RemoveActivity } from './RemoveFromDay';

/** Deleting or archiving an activity: its row folds up (`leaving` = its id), then it is gone. Ask first. */
export function useDeleteActivity() {
  const { leaving, leave, error } = useLeavingRow();
  const remove = ({ id }: Activity) => leave(id, () => deleteActivity(id), 'Nie udało się usunąć. Spróbuj jeszcze raz.');
  const archive = ({ id }: Activity) => leave(id, () => archiveActivity(id), 'Nie udało się zarchiwizować. Spróbuj jeszcze raz.');
  return { leaving, remove, archive, error };
}

/** The question before deleting. */
export function DeleteActivity({ activity, onDelete, onClose }: { activity: Activity; onDelete: () => void; onClose: () => void }) {
  return (
    <Dialog label="Usunąć aktywność?" className="window" role="alertdialog" onClose={onClose}>
      <h2>Usunąć aktywność?</h2>
      <p className="muted">
        <strong>{activity.name}</strong>{' '}
        {activity.onceOn
          ? 'zniknie z dzisiejszej listy.'
          : `${activity.inArchive ? 'zniknie na zawsze' : 'zniknie ze wszystkich dni'}. To, co już odhaczone, zostanie w\u00a0historii.`}
        <br />
        <strong>Tej operacji nie da się cofnąć!</strong>
      </p>
      <div className="row even">
        <button className="btn" onClick={onClose}>
          Anuluj
        </button>
        <button className="btn secondary neutral" onClick={onDelete}>
          Usuń
        </button>
      </div>
    </Dialog>
  );
}

/** The question before archiving. */
export function ArchiveActivity({ activity, onArchive, onClose }: { activity: Activity; onArchive: () => void; onClose: () => void }) {
  return (
    <Dialog label="Zarchiwizować aktywność?" className="window" role="alertdialog" onClose={onClose}>
      <h2>Zarchiwizować aktywność?</h2>
      <p className="muted">
        <strong>{activity.name}</strong> zniknie ze wszystkich dni. Przywrócisz ją z&nbsp;Archiwum.
      </p>
      <div className="row even">
        <button className="btn secondary cancel" onClick={onClose}>
          Anuluj
        </button>
        <button className="btn" onClick={onArchive}>
          Archiwizuj
        </button>
      </div>
    </Dialog>
  );
}

/**
 * A new activity or an existing one. `today`: opened from „Dziś”, where a new one can also be only
 * for today (ticked off at once). `day`: opened from the page of this
 * day: a new one has it chosen, an existing one is deleted only from it. `onlyOn`: a new one, done
 * only on this past day. `onDelete`, `onArchive`:
 * called after the question.
 */
export function ActivityForm({
  activity,
  today = false,
  day,
  onlyOn,
  onDelete,
  onArchive,
  onClose,
}: {
  activity?: Activity;
  today?: boolean;
  day?: Weekday;
  /** 'YYYY-MM-DD', and how to write it: "25 grudnia". */
  onlyOn?: { date: string; name: string };
  onDelete?: () => void;
  onArchive?: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(activity?.name ?? '');
  const [duration, setDuration] = useState(activity?.durationMin ? String(activity.durationMin) : '');
  const [weekdays, setWeekdays] = useState<Weekday[]>(activity?.weekdays ?? (day === undefined ? [] : [day]));
  const [once, setOnce] = useState(today || !!onlyOn);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const title = activity ? 'Edytuj aktywność' : 'Nowa aktywność';

  async function save() {
    setSaving(true); // a double tap must not add it twice
    const input: Omit<ActivityInput, 'weekdays'> = { name, ...(duration.trim() === '' ? {} : { durationMin: Number(duration) }) };
    try {
      const err = await (once ? addOneOffActivity(input, onlyOn?.date) : saveActivity({ ...input, weekdays }, activity?.id));
      if (!err) return onClose();
      setError(err);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się zapisać');
    }
    setSaving(false);
  }

  if (activity && onArchive && archiving) return <ArchiveActivity activity={activity} onArchive={onArchive} onClose={() => setArchiving(false)} />;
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
      <TextField label="Nazwa" placeholder="np. Tenis" value={name} onChange={(e) => setName(e.target.value)} />
      <TextField label="Czas" unit="min" inputMode="numeric" placeholder="opcjonalnie" value={duration} onChange={(e) => setDuration(e.target.value)} />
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
        !onlyOn && <h3>Dni</h3>
      )}
      {!once && <WeekdayChips value={weekdays} onChange={setWeekdays} />}
      {onlyOn && <p className="muted small hint">Tylko {onlyOn.name}, bez stałych dni.</p>}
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
      {onArchive && (
        <button className="btn quiet with-icon" onClick={() => setArchiving(true)}>
          <BoxIcon />
          Archiwizuj aktywność
        </button>
      )}
      {onDelete && (
        <button className="btn quiet with-icon" onClick={() => setDeleting(true)}>
          <TrashIcon />
          {day === undefined ? 'Usuń aktywność' : `Usuń ${FROM_DAY[day]}`}
        </button>
      )}
    </Dialog>
  );
}
