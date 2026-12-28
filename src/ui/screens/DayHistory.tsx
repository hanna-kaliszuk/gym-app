import { plural, useDayHistory, type DayActivity, type DayHistory as DayHistoryData, type DayWorkout } from '../../core';
import { ChevronIcon } from '../components';
import { capital } from '../format';

const HOUR = new Intl.DateTimeFormat('pl-PL', { hour: '2-digit', minute: '2-digit' });
const DAY = new Intl.DateTimeFormat('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' });
const DAY_AND_YEAR = new Intl.DateTimeFormat('pl-PL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** 'YYYY-MM-DD' → that day here, at midnight. */
const dayOf = (key: string): Date => {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d);
};

/** "Piątek, 25 grudnia"; with the year if it is not this one. */
export function dayName(key: string): string {
  const day = dayOf(key);
  return capital((day.getFullYear() === new Date().getFullYear() ? DAY : DAY_AND_YEAR).format(day));
}

/**
 * What was done on one day ('YYYY-MM-DD'): its workouts, each opens its summary, and its activities.
 * The same wherever a day is opened; the window or page around it has the way back.
 */
export function DayHistory({ date, onOpenWorkout }: { date: string; onOpenWorkout: (sessionId: string) => void }) {
  const data = useDayHistory(date);
  return (
    <div className="day-history">
      <div className="day-title">
        <h2>{dayName(date)}</h2>
      </div>
      {data && <Done data={data} onOpenWorkout={onOpenWorkout} />}
    </div>
  );
}

function Done({ data: { workouts, activities }, onOpenWorkout }: { data: DayHistoryData; onOpenWorkout: (sessionId: string) => void }) {
  if (workouts.length + activities.length === 0) return <p className="muted">Nic nie zapisano tego dnia.</p>;
  return (
    <>
      {workouts.length > 0 && (
        <section>
          <h3>{workouts.length === 1 ? 'Trening' : 'Treningi'}</h3>
          <ul className="day-rows">
            {workouts.map((w) => (
              <li key={w.sessionId}>
                <button onClick={() => onOpenWorkout(w.sessionId)}>
                  <WorkoutText workout={w} />
                  <ChevronIcon />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {activities.length > 0 && (
        <section>
          <h3>{activities.length === 1 ? 'Aktywność' : 'Aktywności'}</h3>
          <ul className="day-rows">
            {activities.map((a) => (
              <li key={a.id} className="day-row">
                <ActivityText activity={a} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function WorkoutText({ workout: { planName, startedAt, minutes, setCount } }: { workout: DayWorkout }) {
  const facts = [
    HOUR.format(startedAt),
    ...(minutes === null ? [] : [`${minutes}\u00a0min`]),
    `${setCount}\u00a0${plural(setCount, 'seria', 'serie', 'serii')}`,
  ];
  return (
    <span className="what">
      <b>{planName}</b>
      <span>{facts.join(' · ')}</span>
    </span>
  );
}

function ActivityText({ activity: { name, durationMin } }: { activity: DayActivity }) {
  return (
    <>
      <span className="what">
        <b>{name}</b>
      </span>
      {durationMin !== null && <span className="minutes">{durationMin} min</span>}
    </>
  );
}
