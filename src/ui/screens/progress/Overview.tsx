import { useLayoutEffect, useState, type ReactNode } from 'react';
import { dateKey, plural, useTrainingHome, useWorkoutHistory, type Session, type WorkoutHistoryItem } from '../../../core';
import { Calendar } from '../../charts/Calendar';
import { WeekBars } from '../../charts/WeekBars';
import { BackLink, Dialog, ListRow, PeriodPicker } from '../../components';
import { formatResult } from '../../format';
import { inPeriod, periodLabel, periodOf, type PeriodChoice } from '../../periods';
import { useTitle } from '../../title';
import { WeekGoalHead } from '../WeekGoalHead';

const DATE = new Intl.DateTimeFormat('pl-PL', { weekday: 'short', day: 'numeric', month: 'short' }); // the year is in the heading
const DAY = new Intl.DateTimeFormat('pl-PL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const TIME = new Intl.DateTimeFormat('pl-PL', { hour: '2-digit', minute: '2-digit' });
const SHORT = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short' });

const listedIn = (choice: PeriodChoice, history: WorkoutHistoryItem[]) => {
  const period = periodOf(choice, new Date());
  return history.filter((h) => inPeriod(period, h.session.startedAt));
};

const hintKey = (name: 'day' | 'month') => `hint-calendar-${name}`;

/** The hints are shown again, as on the first launch. */
export function forgetHints() {
  try {
    localStorage.removeItem(hintKey('day'));
    localStorage.removeItem(hintKey('month'));
  } catch {
    /* private mode */
  }
}

/** A hint about tapping the calendar goes away once it has been done (kept on this device). */
function useHint(name: 'day' | 'month'): [visible: boolean, done: () => void] {
  const key = hintKey(name);
  const [visible, setVisible] = useState(() => {
    try {
      return localStorage.getItem(key) === null;
    } catch {
      return true; // private mode
    }
  });
  const done = () => {
    setVisible(false);
    try {
      localStorage.setItem(key, 'done');
    } catch {
      /* private mode */
    }
  };
  return [visible, done];
}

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
 * Start page of Postępy: this week's goal; the calendar and number of workouts of the chosen
 * period; new records. The workouts themselves open from their day or from their number.
 */
export function Overview({
  choice,
  onChoice,
  onOpenList,
  onOpenSession,
  onOpenExercise,
  onStart,
}: {
  choice: PeriodChoice;
  onChoice: (choice: PeriodChoice) => void;
  /** Shows the workouts of the chosen period. */
  onOpenList: () => void;
  onOpenSession: (sessionId: string) => void;
  onOpenExercise: (exerciseId: string) => void;
  /** Nothing here yet: goes to the Trening tab. */
  onStart: () => void;
}) {
  // Calendar day with several workouts, open to choose one.
  const [day, setDay] = useState<string | null>(null);
  const [dayHint, dayHintDone] = useHint('day');
  const [monthHint, monthHintDone] = useHint('month');
  const history = useWorkoutHistory();
  const home = useTrainingHome();
  if (!history || !home) return null;
  if (history.length === 0)
    return (
      <div className="card">
        <h2>Nie ma jeszcze zakończonych treningów.</h2>
        <p className="muted">Po pierwszym treningu zobaczysz tu cel na ten tydzień, kalendarz i nowe rekordy.</p>
        <button className="btn" onClick={onStart}>
          Przejdź do treningu
        </button>
      </div>
    );

  const period = periodOf(choice, new Date());
  // The list also has workouts without sets (e.g. finished by mistake), so they can be deleted;
  // everything else shows the ones that count.
  const listed = listedIn(choice, history);
  const trained = listed.filter((h) => h.counts);
  const dayOf = (h: (typeof trained)[number]) => dateKey(new Date(h.session.startedAt));
  const days = new Set(trained.map(dayOf));
  const ofDay = trained.filter((h) => dayOf(h) === day);
  // The only workout of a day opens at once; more of them are listed first.
  const openDay = (key: string) => {
    dayHintDone();
    const [first, second] = trained.filter((h) => dayOf(h) === key);
    if (first && !second) onOpenSession(first.session.id);
    else setDay(key);
  };
  const { workoutsDone: done, workoutsPlanned: planned } = home.week;

  // From a year to one of its months.
  const openMonth = (month: Date) => {
    monthHintDone();
    const now = new Date();
    onChoice({ range: 'month', back: (now.getFullYear() - month.getFullYear()) * 12 + now.getMonth() - month.getMonth() });
  };

  return (
    <>
      <div className="card goal">
        <WeekGoalHead week={home.week} />
        {planned > 0 && (
          <div className="goal-bar" aria-hidden="true">
            <span style={{ width: `${Math.min(100, (done / planned) * 100)}%` }} />
          </div>
        )}
        {planned > 0 && done >= planned && <p className="goal-done">✓ Cel osiągnięty</p>}
        {/* One week alone says nothing more than the number above. */}
        {home.weeks.filter((w) => w.count > 0).length > 1 && <WeekBars weeks={home.weeks} goal={planned} />}
      </div>

      {/* Everything the period applies to is in one card. */}
      <section className="card period" aria-label="Kalendarz treningów">
        <PeriodPicker value={choice} onChange={onChoice} oldest={Math.min(...history.map((h) => h.session.startedAt))} />
        <Calendar
          period={period}
          active={days}
          label={`Dni z treningiem, ${periodLabel(choice.range, period)}: ${days.size}`}
          onPick={openDay}
          onPickMonth={openMonth}
        />
        {days.size > 0 && (choice.range === 'year' ? monthHint : dayHint) && (
          <p className="muted small cal-hint">
            {choice.range === 'year' ? 'Stuknij miesiąc, żeby zobaczyć jego dni.' : 'Stuknij zielony dzień, żeby zobaczyć trening.'}
          </p>
        )}
        <CountRow onClick={listed.length > 0 ? onOpenList : undefined}>
          <strong>{trained.length}</strong> {workouts(trained.length)}
        </CountRow>
      </section>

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

      {home.records.length > 0 && (
        <div className="card">
          <h2>
            Nowe rekordy <span className="muted small">ostatnie 30 dni</span>
          </h2>
          <ul className="list">
            {home.records.map(({ exercise, set, previous }) => (
              <ListRow key={set.id} onClick={() => onOpenExercise(exercise.id)}>
                <strong>{exercise.name}</strong>
                <br />
                <span className="muted small">
                  {formatResult(exercise.type, set)}
                  {previous ? ` (było ${formatResult(exercise.type, previous)})` : ''} · {SHORT.format(set.endedAt)}
                </span>
              </ListRow>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

/** The number of workouts; opens their list, if there is anything to list. */
function CountRow({ onClick, children }: { onClick?: () => void; children: ReactNode }) {
  if (!onClick) return <p className="count-row">{children}</p>;
  return (
    <button className="count-row" onClick={onClick}>
      <span>{children}</span>
      <span className="count-more">
        Zobacz listę{' '}
        <span className="chevron" aria-hidden="true">
          ›
        </span>
      </span>
    </button>
  );
}

/** Workouts of the chosen period, newest first. */
export function WorkoutList({
  choice,
  scroll,
  onBack,
  onOpenSession,
}: {
  choice: PeriodChoice;
  /** Where the list was left, to return to the same place from a workout. */
  scroll: number;
  onBack: () => void;
  onOpenSession: (sessionId: string) => void;
}) {
  useTitle('Treningi');
  const history = useWorkoutHistory();
  const ready = history !== undefined;
  useLayoutEffect(() => {
    if (ready) window.scrollTo(0, scroll);
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!history) return null;
  const listed = listedIn(choice, history);
  return (
    <>
      <BackLink onClick={onBack} label="Przegląd" />
      <h2 className="section-title">{periodLabel(choice.range, periodOf(choice, new Date()))}</h2>
      {listed.length === 0 ? (
        <p className="muted">W tym okresie nie było treningów.</p>
      ) : (
        <div className="card">
          <ul className="list workouts">
            {listed.map(({ session: s, setCount }) => (
              <WorkoutRow key={s.id} session={s} setCount={setCount} when={DATE} onOpen={onOpenSession} />
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
