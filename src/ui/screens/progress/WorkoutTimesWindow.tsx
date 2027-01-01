import { useState } from 'react';
import { changeWorkoutTimes, dateKey, errorText, type Session } from '../../../core';
import { Dialog, TextField } from '../../components';
import { LeaveUnsaved } from '../RemoveFromDay';
import { T } from '../../texts';

/** The day of a finished workout and how long it took. For one written down afterwards it may be not known. */
export function WorkoutTimesWindow({ session, minutes, onClose }: { session: Session; minutes: number | null; onClose: () => void }) {
  const [start] = useState({ date: dateKey(new Date(session.startedAt)), length: String(minutes ?? '') });
  const [date, setDate] = useState(start.date);
  const [length, setLength] = useState(start.length);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const title = T.finished.times;

  const typed = (set: (value: string) => void) => (e: { target: { value: string } }) => {
    setError(null);
    set(e.target.value);
  };

  const cancel = () => (date !== start.date || length.trim() !== start.length ? setLeaving(true) : onClose());

  async function save() {
    setSaving(true);
    try {
      // Unchanged, it is not sent: the exact time stays.
      const typedIn = length.trim();
      await changeWorkoutTimes(session.id, { date, ...(typedIn === start.length ? {} : { minutes: typedIn === '' ? null : Number(typedIn) }) });
      onClose();
    } catch (e) {
      setError(errorText(e, T.common.notSaved));
      setSaving(false);
    }
  }

  return (
    // A tap outside does not close it: nothing typed is lost.
    <Dialog label={title} className="window" tapOutside={false} onClose={cancel}>
      <h2>{title}</h2>
      <div className="times-form">
        <TextField label={T.common.date} type="date" value={date} max={dateKey(new Date())} onChange={typed(setDate)} />
        <TextField label={T.finished.length} unit={T.units.min} inputMode="numeric" placeholder={T.workout.noLoad} value={length} onChange={typed(setLength)} />
      </div>
      {error && (
        <p className="error small" role="alert">
          {error}
        </p>
      )}
      <div className="row even">
        <button className="btn secondary cancel" onClick={cancel}>
          {T.common.cancel}
        </button>
        <button className="btn" disabled={saving} onClick={() => void save()}>
          {T.common.save}
        </button>
      </div>
      {leaving && (
        <LeaveUnsaved onLeave={onClose} onClose={() => setLeaving(false)}>
          {T.finished.timesLost}
        </LeaveUnsaved>
      )}
    </Dialog>
  );
}
