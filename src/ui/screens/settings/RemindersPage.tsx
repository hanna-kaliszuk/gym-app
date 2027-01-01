import { useState } from 'react';
import { plural, reminderDelay, saveBodyReminders, useBodyReminders, type BodyReminders, type ReminderState, type ReminderWeeks } from '../../../core';
import { Choice } from '../../components';
import { dateOf, DAY_MONTH } from '../../format';

/** 0 = never: Choice has no empty value. */
const WEEKS: { value: 0 | 1 | 2 | 4; label: string }[] = [
  { value: 1, label: 'Co tydz.' },
  { value: 2, label: 'Co 2 tyg.' },
  { value: 4, label: 'Co 4 tyg.' },
  { value: 0, label: 'Nigdy' },
];

const days = (n: number) => `${n} ${plural(n, 'dzień', 'dni', 'dni')}`;

/** Two cards, each with the next day and how often; a tap on a choice saves it. */
export function RemindersPage() {
  const reminders = useBodyReminders();
  const [failed, setFailed] = useState(false);
  if (!reminders) return null;

  const save = (change: Partial<BodyReminders>) =>
    void saveBodyReminders(change).then(
      () => setFailed(false),
      () => setFailed(true),
    );

  return (
    <div>
      <Reminder title="Następny pomiar" none="jeszcze bez pomiarów" label="Pomiary: jak często" state={reminders.measurements} onChange={(measurements) => save({ measurements })} />
      <Reminder title="Następne zdjęcia" none="jeszcze bez zdjęć" label="Zdjęcia: jak często" state={reminders.photos} onChange={(photos) => save({ photos })} />
      {failed && (
        <p className="error" role="alert">
          Nie udało się zapisać. Spróbuj jeszcze raz.
        </p>
      )}
    </div>
  );
}

function Reminder({ title, none, label, state, onChange }: { title: string; none: string; label: string; state: ReminderState; onChange: (weeks: ReminderWeeks) => void }) {
  const { weeks, next, daysLeft } = state;
  const delay = reminderDelay(state);
  return (
    <section className="setting-card reminder">
      <h2>{title}</h2>
      <div className="next">
        {next === null || daysLeft === null ? (
          <b className="muted">{weeks === null ? 'bez przypomnień' : none}</b>
        ) : delay?.days === 0 ? (
          <b>dziś</b>
        ) : delay ? (
          <>
            <b>teraz</b>
            <span>{days(delay.days)} po terminie</span>
          </>
        ) : (
          <>
            <b>{DAY_MONTH.format(dateOf(next))}</b>
            <span>{daysLeft === 1 ? 'jutro' : `za ${days(daysLeft)}`}</span>
          </>
        )}
      </div>
      <Choice label={label} options={WEEKS} value={weeks ?? 0} onChange={(chosen) => onChange(chosen === 0 ? null : chosen)} />
    </section>
  );
}
