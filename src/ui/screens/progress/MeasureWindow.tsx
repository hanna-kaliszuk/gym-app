import { useEffect, useRef, useState } from 'react';
import { dateKey, deleteMeasuredDay, formatNumber, saveMeasurements, useMeasurements, valuesBefore, WrongValues } from '../../../core';
import { CrossIcon, Dialog, TextField } from '../../components';
import { dateOf, dayOf } from '../../format';
import { LeaveUnsaved } from '../RemoveFromDay';

/**
 * All measurements of one day at once. Without `date` a new entry, of today or another chosen day;
 * with it that day, whose values can also be taken away.
 */
export function MeasureWindow({ date: given, onSaved, onDeleted, onClose }: { date?: string; onSaved?: (date: string) => void; onDeleted?: () => void; onClose: () => void }) {
  const data = useMeasurements();
  const [date, setDate] = useState(() => given ?? dateKey(new Date()));
  // Only what was changed; the other fields show what is saved for the day.
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [error, setError] = useState<{ text: string; metricIds: string[] } | null>(null);
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState<'leave' | 'delete' | null>(null);
  const fields = useRef<HTMLDivElement>(null);

  // The cursor goes to what is wrong.
  useEffect(() => {
    if (error) fields.current?.querySelector<HTMLInputElement>('[aria-invalid]')?.focus();
  }, [error]);

  if (!data) return null;
  const { metrics, measurements, days } = data;
  const saved = Object.fromEntries(measurements.filter((m) => m.date === date).map((m) => [m.metricId, formatNumber(m.value)]));
  const before = valuesBefore(date, metrics, measurements);
  const value = (id: string) => typed[id] ?? saved[id] ?? '';
  const changes = Object.fromEntries(Object.entries(typed).filter(([id, v]) => v.trim() !== (saved[id] ?? '')));
  const changed = Object.keys(changes).length > 0;
  // A day without anything is chosen from the calendar to add to it.
  const editing = given !== undefined && days.includes(given);
  const title = editing ? 'Popraw pomiary' : 'Dodaj pomiary';

  const type = (id: string, text: string) => {
    setError(null);
    setTyped({ ...typed, [id]: text });
  };
  const cancel = () => (changed ? setAsking('leave') : onClose());
  const run = async (action: () => Promise<void>) => {
    if (saving) return;
    setSaving(true);
    try {
      await action();
      onClose();
    } catch (e) {
      setAsking(null);
      setError({ text: e instanceof Error ? e.message : 'Nie udało się zapisać', metricIds: e instanceof WrongValues ? e.metricIds : [] });
      setSaving(false);
    }
  };
  const save = () =>
    run(async () => {
      await saveMeasurements(date, changes);
      onSaved?.(date);
    });

  return (
    // A tap outside does not close it: nothing typed is lost.
    <Dialog label={title} className="window" tapOutside={false} onClose={cancel}>
      <h2>{title}</h2>
      <div className={editing ? 'two measure-fields clearable' : 'two measure-fields'} ref={fields}>
        {given === undefined ? (
          <TextField
            label="Data"
            type="date"
            max={dateKey(new Date())}
            value={date}
            onChange={(e) => {
              setError(null);
              setDate(e.target.value);
            }}
          />
        ) : (
          <TextField label="Data" readOnly value={dayOf(dateOf(given).getTime())} />
        )}
        {metrics.map((m) => (
          <div key={m.id} className="measure-field">
            <TextField
              label={m.name}
              unit={m.unit}
              inputMode="decimal"
              value={value(m.id)}
              placeholder={editing ? 'brak' : before[m.id] === undefined ? '' : formatNumber(before[m.id]!)}
              invalid={error?.metricIds.includes(m.id)}
              onChange={(e) => type(m.id, e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void save()}
            />
            {editing && value(m.id) !== '' && (
              <button className="clear-field" aria-label={`Wyczyść: ${m.name.toLowerCase()}`} onClick={() => type(m.id, '')}>
                <CrossIcon />
              </button>
            )}
          </div>
        ))}
      </div>
      {error ? (
        <p className="error hint" role="alert">
          {error.text}
        </p>
      ) : (
        !editing && <p className="muted hint">{Object.keys(before).length > 0 ? 'W pustych polach widać ostatnie pomiary. Uzupełnij je aktualnymi danymi.' : 'Puste pola się nie zapiszą.'}</p>
      )}
      <div className="row even">
        <button className="btn secondary cancel" onClick={cancel}>
          Anuluj
        </button>
        <button className="btn" disabled={saving || metrics.every((m) => value(m.id).trim() === '')} onClick={() => void save()}>
          Zapisz
        </button>
      </div>
      {editing && (
        <button className="btn secondary quiet" onClick={() => setAsking('delete')}>
          Usuń pomiary z tego dnia
        </button>
      )}
      {asking === 'leave' && (
        <LeaveUnsaved onLeave={onClose} onClose={() => setAsking(null)}>
          {editing ? `Zmiany w\u00a0pomiarach z\u00a0dnia ${dayOf(dateOf(date).getTime())} nie zostaną zapisane.` : 'Wpisane pomiary nie zostaną zapisane.'}
        </LeaveUnsaved>
      )}
      {asking === 'delete' && (
        <DeleteDay
          date={date}
          onDelete={() =>
            void run(async () => {
              await deleteMeasuredDay(date);
              onDeleted?.();
            })
          }
          onClose={() => setAsking(null)}
        />
      )}
    </Dialog>
  );
}

function DeleteDay({ date, onDelete, onClose }: { date: string; onDelete: () => void; onClose: () => void }) {
  const title = 'Usunąć pomiary?';
  return (
    <Dialog label={title} className="window" role="alertdialog" onClose={onClose}>
      <h2>{title}</h2>
      <p className="muted">
        <span className="main-text">Znikną wszystkie wyniki z&nbsp;dnia {dayOf(dateOf(date).getTime())}.</span>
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
