import { useState } from 'react';
import { dateKey, plural, useTrainingHome, useWorkoutHistory } from '../../../core';
import { Calendar } from '../../charts/Calendar';
import { WeekBars } from '../../charts/WeekBars';
import { ListRow } from '../../components';
import { formatResult } from '../../format';
import { lastWeeks, perMonth, perWeek, RANGES, type Range } from '../../periods';

const DATE = new Intl.DateTimeFormat('pl-PL', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const SHORT = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short' });
const WITH_YEAR = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short', year: 'numeric' });
const SHOWN = 5;

const workouts = (n: number) => plural(n, 'trening', 'treningi', 'treningów');

/** Start page of Postępy: this week's goal, then the chosen period, records and all workouts. */
export function Overview({
  onOpenSession,
  onOpenExercise,
}: {
  onOpenSession: (sessionId: string) => void;
  onOpenExercise: (exerciseId: string) => void;
}) {
  const [range, setRange] = useState<Range>('quarter');
  const [all, setAll] = useState(false);
  const history = useWorkoutHistory();
  const home = useTrainingHome();
  if (!history || !home) return null;
  if (history.length === 0) return <p className="muted">Nie ma jeszcze zakończonych treningów.</p>;

  const now = new Date();
  const weeks = lastWeeks(RANGES.find((r) => r.id === range)!.weeks, now);
  // Any workout with at least one set counts, whatever the plan; empty ones are only listed.
  const trained = history.filter((h) => h.setCount > 0);
  const since = (range === 'year' ? WITH_YEAR : SHORT).format(weeks[0]);
  const inRange = trained.filter((h) => h.session.startedAt >= weeks[0]!.getTime());
  const days = new Set(inRange.map((h) => dateKey(new Date(h.session.startedAt))));
  const sets = inRange.reduce((n, h) => n + h.setCount, 0);
  const times = trained.map((h) => h.session.startedAt);
  const { workoutsDone: done, workoutsPlanned: planned } = home.week;

  return (
    <>
      <div className="card goal">
        <h2>Ten tydzień</h2>
        <p className="goal-text">
          {planned > 0 ? (
            <>
              <strong>{done}</strong> z {planned} {plural(planned, 'treningu', 'treningów', 'treningów')}
            </>
          ) : (
            <>
              <strong>{done}</strong> {workouts(done)}
            </>
          )}
        </p>
        {planned > 0 && (
          <div className="goal-bar" aria-hidden="true">
            <span style={{ width: `${Math.min(100, (done / planned) * 100)}%` }} />
          </div>
        )}
      </div>

      <div className="segmented four range" role="radiogroup" aria-label="Zakres">
        {RANGES.map((r) => (
          <button key={r.id} role="radio" aria-checked={range === r.id} onClick={() => setRange(r.id)}>
            {r.label}
          </button>
        ))}
      </div>

      <div className="card">
        <h2>
          Kalendarz{' '}
          <span className="muted small">
            {since} – {(range === 'year' ? WITH_YEAR : SHORT).format(now)}
          </span>
        </h2>
        <Calendar weeks={weeks} active={days} label={`Dni z treningiem od ${since}: ${days.size}`} />
      </div>

      <div className="tiles">
        <div className="card stat">
          <span className="muted small">Treningi</span>
          <span className="stat-value">{inRange.length}</span>
        </div>
        <div className="card stat">
          <span className="muted small">Serie</span>
          <span className="stat-value">{sets}</span>
        </div>
      </div>

      {range !== 'week' && (
        <div className="card">
          <h2>{range === 'year' ? 'Treningi w miesiącach' : 'Treningi w tygodniach'}</h2>
          {range === 'year' ? <WeekBars periods={perMonth(times, now)} unit="month" /> : <WeekBars periods={perWeek(times, weeks.length, now)} />}
        </div>
      )}

      {home.records.length > 0 && (
        <div className="card">
          <h2>
            Nowe rekordy <span className="muted small">ostatnie 30 dni</span>
          </h2>
          <ul className="list">
            {home.records.map(({ exercise, set }) => (
              <ListRow key={set.id} onClick={() => onOpenExercise(exercise.id)}>
                <strong>{exercise.name}</strong>
                <br />
                <span className="muted small">
                  {formatResult(exercise.type, set)} · {SHORT.format(set.endedAt)}
                </span>
              </ListRow>
            ))}
          </ul>
        </div>
      )}

      <div className="card">
        <h2>Treningi</h2>
        <ul className="list workouts">
          {(all ? history : history.slice(0, SHOWN)).map(({ session: s, setCount }) => (
            <ListRow key={s.id} onClick={() => onOpenSession(s.id)}>
              <strong>{s.planName}</strong> <span className="muted small">{DATE.format(s.startedAt)}</span>
              <br />
              <span className="muted small">
                {setCount} {plural(setCount, 'seria', 'serie', 'serii')}
                {s.endedEarly ? ' · zakończony wcześniej' : ''}
                {!s.inQueue ? ' · poza kolejką' : ''}
              </span>
            </ListRow>
          ))}
        </ul>
        {!all && history.length > SHOWN && (
          <button className="btn secondary" onClick={() => setAll(true)}>
            Pokaż wszystkie ({history.length})
          </button>
        )}
      </div>
    </>
  );
}
