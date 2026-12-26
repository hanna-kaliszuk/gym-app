import { useRef, useState } from 'react';
import { dateKey, plural, useTrainingHome, useWorkoutHistory, type Session } from '../../../core';
import { Calendar } from '../../charts/Calendar';
import { Dialog, ListRow, PeriodPicker } from '../../components';
import { formatResult } from '../../format';
import { inPeriod, periodLabel, periodOf, type PeriodChoice } from '../../periods';

const DATE = new Intl.DateTimeFormat('pl-PL', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const DAY = new Intl.DateTimeFormat('pl-PL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const TIME = new Intl.DateTimeFormat('pl-PL', { hour: '2-digit', minute: '2-digit' });
const SHORT = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short' });

const workouts = (n: number) => plural(n, 'trening', 'treningi', 'treningów');

function WorkoutRow({
  session: s,
  setCount,
  when,
  onOpen,
}: {
  session: Session;
  setCount: number;
  /** How the start is written: the date, or only the hour under a heading with the date. */
  when: Intl.DateTimeFormat;
  onOpen: (id: string) => void;
}) {
  return (
    <ListRow onClick={() => onOpen(s.id)}>
      <strong>{s.planName}</strong> <span className="muted small">{when.format(s.startedAt)}</span>
      <br />
      <span className="muted small">
        {setCount} {plural(setCount, 'seria', 'serie', 'serii')}
        {s.endedEarly ? ' · zakończony wcześniej' : ''}
        {!s.inQueue ? ' · poza kolejką' : ''}
      </span>
    </ListRow>
  );
}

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
  // Calendar day with several workouts, open to choose one.
  const [day, setDay] = useState<string | null>(null);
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
  const dayOf = (h: (typeof trained)[number]) => dateKey(new Date(h.session.startedAt));
  const days = new Set(trained.map(dayOf));
  const ofDay = trained.filter((h) => dayOf(h) === day);
  // The only workout of a day opens at once; more of them are listed first.
  const openDay = (key: string) => {
    const [first, second] = trained.filter((h) => dayOf(h) === key);
    if (first && !second) onOpenSession(first.session.id);
    else setDay(key);
  };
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
        <Calendar
          period={period}
          active={days}
          label={`Dni z treningiem, ${periodLabel(choice.range, period)}: ${days.size}`}
          onPick={openDay}
        />
      </div>

      {ofDay.length > 0 && (
        <Dialog label="Treningi z tego dnia" className="sheet" onClose={() => setDay(null)}>
          <h2>{DAY.format(ofDay[0]!.session.startedAt)}</h2>
          <ul className="list">
            {ofDay.map(({ session: s, setCount }) => (
              <WorkoutRow key={s.id} session={s} setCount={setCount} when={TIME} onOpen={onOpenSession} />
            ))}
          </ul>
          <button className="btn quiet" onClick={() => setDay(null)}>
            Zamknij
          </button>
        </Dialog>
      )}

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
              <WorkoutRow key={s.id} session={s} setCount={setCount} when={DATE} onOpen={onOpenSession} />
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
