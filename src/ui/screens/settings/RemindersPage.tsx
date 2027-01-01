import { useState } from 'react';
import { reminderDelay, saveBodyReminders, useBodyReminders, type BodyReminders, type ReminderState, type ReminderWeeks } from '../../../core';
import { Choice } from '../../components';
import { dateOf, DAY_MONTH } from '../../format';
import { T } from '../../texts';

/** 0 = never: Choice has no empty value. */
const WEEKS: { value: 0 | 1 | 2 | 4; label: string }[] = [
  { value: 1, label: T.reminders.everyWeek },
  { value: 2, label: T.reminders.every2Weeks },
  { value: 4, label: T.reminders.every4Weeks },
  { value: 0, label: T.reminders.never },
];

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
      <Reminder title={T.reminders.nextMeasurement} none={T.reminders.noMeasurements} label={T.reminders.measurementsHowOften} state={reminders.measurements} onChange={(measurements) => save({ measurements })} />
      <Reminder title={T.reminders.nextPhotos} none={T.reminders.noPhotos} label={T.reminders.photosHowOften} state={reminders.photos} onChange={(photos) => save({ photos })} />
      {failed && (
        <p className="error" role="alert">
          {T.common.notSavedRetry}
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
          <b className="muted">{weeks === null ? T.reminders.off : none}</b>
        ) : delay?.days === 0 ? (
          <b>{T.dates.todayInside}</b>
        ) : delay ? (
          <>
            <b>{T.reminders.now}</b>
            <span>{T.reminders.late(delay.days)}</span>
          </>
        ) : (
          <>
            <b>{DAY_MONTH.format(dateOf(next))}</b>
            <span>{daysLeft === 1 ? T.dates.tomorrowInside : T.reminders.inDays(daysLeft)}</span>
          </>
        )}
      </div>
      <Choice label={label} options={WEEKS} value={weeks ?? 0} onChange={(chosen) => onChange(chosen === 0 ? null : chosen)} />
    </section>
  );
}
