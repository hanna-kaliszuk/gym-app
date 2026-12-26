import { useRef } from 'react';
import { dateKey, plural, useTrainingHome, useWorkoutHistory } from '../../../core';
import { Calendar } from '../../charts/Calendar';
import { ListRow, PeriodPicker } from '../../components';
import { formatResult } from '../../format';
import { inPeriod, periodLabel, periodOf, type PeriodChoice } from '../../periods';

const DATE = new Intl.DateTimeFormat('pl-PL', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const SHORT = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short' });

const workouts = (n: number) => plural(n, 'trening', 'treningi', 'treningów');

/**
 * Start page of Postępy: this week's goal, the calendar and number of workouts of the chosen
 * period, new records. The workouts themselves open from their number.
 */
export function Overview({
  choice,
  onChoice,
  listOpen,
  onListOpen,
  onOpenSession,
  onOpenExercise,
}: {
  choice: PeriodChoice;
  onChoice: (choice: PeriodChoice) => void;
  /** The workouts behind the number are shown. */
  listOpen: boolean;
  onListOpen: (open: boolean) => void;
  onOpenSession: (sessionId: string) => void;
  onOpenExercise: (exerciseId: string) => void;
}) {
  const tile = useRef<HTMLButtonElement>(null);
  const history = useWorkoutHistory();
  const home = useTrainingHome();
  if (!history || !home) return null;
  if (history.length === 0)
    return (
      <div className="card">
        <h2>Nie ma jeszcze zakończonych treningów.</h2>
        <p className="muted">Po pierwszym treningu zobaczysz tu cel na ten tydzień, kalendarz i nowe rekordy.</p>
      </div>
    );

  const period = periodOf(choice, new Date());
  // The list also has workouts without sets (e.g. finished by mistake), so they can be deleted;
  // everything else counts any workout with at least one set, whatever the plan.
  const listed = history.filter((h) => inPeriod(period, h.session.startedAt));
  const trained = listed.filter((h) => h.setCount > 0);
  const days = new Set(trained.map((h) => dateKey(new Date(h.session.startedAt))));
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

      <PeriodPicker value={choice} onChange={onChoice} oldest={Math.min(...history.map((h) => h.session.startedAt))} />

      <div className="card">
        <h2>Kalendarz</h2>
        <Calendar period={period} active={days} label={`Dni z treningiem, ${periodLabel(choice.range, period)}: ${days.size}`} />
      </div>

      <button
        ref={tile}
        className="card count-tile"
        aria-expanded={listOpen}
        onClick={() => {
          onListOpen(!listOpen);
          // Bring the list into view: on a small phone it would open below the screen.
          if (!listOpen) requestAnimationFrame(() => tile.current?.scrollIntoView({ block: 'start' }));
        }}
      >
        <span className="stat">
          <span className="muted small">Treningi w tym okresie</span>
          <span className="stat-value">{trained.length}</span>
        </span>
        <span className="chevron" aria-hidden="true">
          ›
        </span>
      </button>

      {listOpen && (
        <div className="card">
          <h2>Treningi</h2>
          {listed.length === 0 && <p className="muted">W tym okresie nie było treningów.</p>}
          <ul className="list workouts">
            {listed.map(({ session: s, setCount }) => (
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
    </>
  );
}
