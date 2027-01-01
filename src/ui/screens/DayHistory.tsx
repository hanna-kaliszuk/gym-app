import { useState, type ReactNode } from 'react';
import { deleteWorkout, removeDoneActivity, useDayHistory, type DayActivity, type DayWorkout } from '../../core';
import { ChevronIcon, PencilIcon, PlusIcon, TrashIcon } from '../components';
import { dayInOneLine, weekDayName } from '../format';
import { AddDoneActivity, DeleteWorkout, PickPastPlan } from './DayEditWindows';
import { T } from '../texts';

const SHORT_DAY = new Intl.DateTimeFormat(T.locale, { day: 'numeric', month: 'long' });
const DAY_AND_YEAR = new Intl.DateTimeFormat(T.locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** 'YYYY-MM-DD' → that day here, at midnight. */
const dayOf = (key: string): Date => {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d);
};

/** "Piątek, 25 grudnia"; with the year if it is not this one. */
export function dayName(key: string): string {
  const day = dayOf(key);
  return day.getFullYear() === new Date().getFullYear() ? weekDayName(key) : dayInOneLine(DAY_AND_YEAR.format(day));
}

/** "25 grudnia" */
export const dayAndMonth = (key: string): string => SHORT_DAY.format(dayOf(key));

/**
 * What was done on one day ('YYYY-MM-DD'), today or earlier: its workouts, each opens its summary,
 * and its activities. The pencil turns on adding and deleting; on an empty day there is only adding.
 * The same wherever a day is opened; the window or page around it has the way back.
 */
export function DayHistory({
  date,
  onOpenWorkout,
  onAddWorkout,
}: {
  date: string;
  onOpenWorkout: (sessionId: string) => void;
  /** A plan was chosen for a workout done on this day: opens its page (PastWorkout). */
  onAddWorkout: (planId: string) => void;
}) {
  const data = useDayHistory(date);
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState<'workout' | 'activity' | null>(null);
  const [asking, setAsking] = useState<DayWorkout | null>(null);
  const [failed, setFailed] = useState(false);
  if (!data) return null;
  const { workouts, activities, otherActivities } = data;
  const empty = workouts.length + activities.length === 0;

  function remove(action: Promise<void>) {
    setAsking(null);
    action.then(
      () => setFailed(false),
      () => setFailed(true),
    );
  }

  return (
    <>
      <div className="day-history">
        <div className="day-title">
          <h2>{dayName(date)}</h2>
          {!empty &&
            (editing ? (
              <button className="done-btn" onClick={() => setEditing(false)}>
                <span>{T.common.done}</span>
              </button>
            ) : (
              <RoundButton label={T.day.edit} onClick={() => setEditing(true)}>
                <PencilIcon />
              </RoundButton>
            ))}
        </div>
        {(workouts.length > 0 || editing || empty) && (
          <Section
            title={workouts.length > 1 ? T.day.workouts : T.day.workout}
            add={editing || empty ? { label: T.day.addWorkout, onClick: () => setAdding('workout') } : undefined}
          >
            {workouts.map((w) =>
              editing ? (
                <li key={w.sessionId} className="day-row">
                  <WorkoutText workout={w} />
                  <Delete name={w.planName} onClick={() => setAsking(w)} />
                </li>
              ) : (
                <li key={w.sessionId}>
                  <button className="day-row" onClick={() => onOpenWorkout(w.sessionId)}>
                    <WorkoutText workout={w} />
                    <ChevronIcon />
                  </button>
                </li>
              ),
            )}
          </Section>
        )}
        {(activities.length > 0 || editing || empty) && (
          <Section
            title={activities.length === 1 && !editing ? T.day.activity : T.day.activities}
            add={editing || empty ? { label: T.day.addActivity, onClick: () => setAdding('activity') } : undefined}
          >
            {activities.map((a) => (
              <li key={a.id} className="day-row">
                <ActivityText activity={a} />
                {editing && <Delete name={a.name} onClick={() => remove(removeDoneActivity(a.id, date))} />}
              </li>
            ))}
          </Section>
        )}
        {failed && (
          <p className="error small" role="alert">
            {T.common.notDeleted}
          </p>
        )}
      </div>
      {adding === 'workout' && <PickPastPlan onPick={onAddWorkout} onClose={() => setAdding(null)} />}
      {adding === 'activity' && <AddDoneActivity date={date} others={otherActivities} onClose={() => setAdding(null)} />}
      {asking && (
        <DeleteWorkout workout={asking} date={date} onDelete={() => remove(deleteWorkout(asking.sessionId))} onClose={() => setAsking(null)} />
      )}
    </>
  );
}

/** A heading with its rows. With `add`: a round plus at the heading, or a flat row when there is nothing yet. */
export function Section({ title, add, children }: { title: string; add?: { label: string; onClick: () => void }; children: ReactNode[] }) {
  return (
    <section>
      <div className="day-section">
        <h3>{title}</h3>
        {add && children.length > 0 && (
          <RoundButton label={add.label} onClick={add.onClick}>
            <PlusIcon />
          </RoundButton>
        )}
      </div>
      {children.length > 0 ? (
        <ul className="day-rows">{children}</ul>
      ) : (
        add && (
          <button className="add-flat" onClick={add.onClick}>
            {add.label}
            <span className="row-plus">
              <PlusIcon />
            </span>
          </button>
        )
      )}
    </section>
  );
}

/** A small circle in line with the right edge, with a full-size area to tap. */
export function RoundButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button className="icon-btn small-round" aria-label={label} onClick={onClick}>
      <span>{children}</span>
    </button>
  );
}

function Delete({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <button className="day-delete" aria-label={T.day.remove(name)} onClick={onClick}>
      <TrashIcon />
    </button>
  );
}

function WorkoutText({ workout: { planName, minutes, setCount } }: { workout: DayWorkout }) {
  const facts = [
    ...(minutes === null ? [] : [T.units.minutesInOneLine(minutes)]),
    T.units.sets(setCount),
  ];
  return (
    <span className="what">
      <b>{planName}</b>
      <span>{facts.join(' · ')}</span>
    </span>
  );
}

export function ActivityText({ activity: { name, durationMin } }: { activity: DayActivity }) {
  return (
    <>
      <span className="what">
        <b>{name}</b>
      </span>
      {durationMin !== null && <span className="minutes">{T.units.inMinutes(durationMin)}</span>}
    </>
  );
}
