import { useState } from 'react';
import { changeWorkoutTimes, dateKey, type Session } from '../../../core';
import { Dialog, TextField } from '../../components';

/** When a finished workout was and how long it took. One written down afterwards has no time, and may have no hour. */
export function WorkoutTimesWindow({ session, minutes, onClose }: { session: Session; minutes: number | null; onClose: () => void }) {
  const at = new Date(session.startedAt);
  const [date, setDate] = useState(dateKey(at));
  const [hour, setHour] = useState(session.hourUnknown ? '' : `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`);
  const [length, setLength] = useState(String(minutes ?? ''));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const title = 'Data i czas';

  const typed = (set: (value: string) => void) => (e: { target: { value: string } }) => {
    setError(null);
    set(e.target.value);
  };

  async function save() {
    setSaving(true);
    try {
      // Unchanged, it is not sent: the exact time stays.
      const changed = minutes !== null && length.trim() !== String(minutes);
      await changeWorkoutTimes(session.id, { date, hour: hour || null, ...(changed ? { minutes: length.trim() === '' ? NaN : Number(length) } : {}) });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się zapisać');
      setSaving(false);
    }
  }

  return (
    // A tap outside does not close it: nothing typed is lost.
    <Dialog label={title} className="window" tapOutside={false} onClose={onClose}>
      <h2>{title}</h2>
      <div className="times-form">
        <TextField label="Data" type="date" value={date} max={dateKey(new Date())} onChange={typed(setDate)} />
        <div className="two">
          <label className={`well-field hour ${hour ? '' : 'empty'}`}>
            <span>Godzina</span>
            <input type="time" value={hour} onChange={typed(setHour)} />
            <span className="unknown" aria-hidden="true">
              {session.addedLater ? 'nie pamiętam' : ''}
            </span>
          </label>
          {minutes !== null && <TextField label="Czas" unit="min" inputMode="numeric" value={length} onChange={typed(setLength)} />}
        </div>
      </div>
      {error && (
        <p className="error small" role="alert">
          {error}
        </p>
      )}
      <div className="row even">
        <button className="btn secondary cancel" onClick={onClose}>
          Anuluj
        </button>
        <button className="btn" disabled={saving} onClick={() => void save()}>
          Zapisz
        </button>
      </div>
    </Dialog>
  );
}
