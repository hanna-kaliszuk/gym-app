import { useEffect, useState } from 'react';
import {
  dateKey,
  plural,
  setActivityDone,
  startWorkout,
  useActivities,
  usePlanTimes,
  useTrainingHome,
  useWorkoutHistory,
  type Activity,
  type TrainingHome,
} from '../../core';
import { WeekBars } from '../charts/WeekBars';
import { WeekStrip } from '../charts/WeekStrip';
import { WarningIcon } from '../components';
import { formatWeekdays } from '../format';
import { useNow } from '../hooks';
import { ImportPlan } from './ImportPlan';
import { WeekGoalHead } from './WeekGoalHead';
import { ActiveWorkout } from './workout/ActiveWorkout';
import { WorkoutSummary } from './workout/WorkoutSummary';

interface Links {
  onOpenActivities: () => void;
  onOpenBackup: () => void;
}

export function TrainingScreen({ onOpenSettings, ...links }: Links & { onOpenSettings: () => void }) {
  const [summaryId, setSummaryId] = useState<string | null>(null);
  // The app can stay open overnight: "today" has to follow the clock.
  useNow(60_000);
  const data = useTrainingHome();
  if (!data) return null;

  if (summaryId) return <WorkoutSummary sessionId={summaryId} onClose={() => setSummaryId(null)} />;

  // An unfinished workout is resumed automatically (e.g. after closing the app).
  if (data.activeWorkout)
    return <ActiveWorkout session={data.activeWorkout} onFinished={setSummaryId} onOpenSettings={onOpenSettings} />;

  if (!data.hasPlans) {
    return (
      <div className="card">
        <h2>Zacznij od planu</h2>
        <p className="muted">Zaimportuj plan z pliku .md albo utwórz go w zakładce Plan.</p>
        <ImportPlan />
      </div>
    );
  }

  return <Home data={data} {...links} />;
}

/** Start screen, meant to fit without scrolling: the week, the workout to start, the goal, today's activities. */
function Home({ data, onOpenActivities, onOpenBackup }: Links & { data: TrainingHome }) {
  const plans = usePlanTimes();
  const history = useWorkoutHistory();
  const activities = useActivities();
  if (!plans || !history || !activities) return null;
  const today = data.todaysActivities;

  return (
    <div className="home">
      <WeekStrip
        now={new Date()}
        trained={new Set(history.filter((h) => h.setCount > 0).map((h) => dateKey(new Date(h.session.startedAt))))}
        planned={new Set(plans.flatMap(({ plan }) => plan.weekdays))}
      />

      <StartCard data={data} minutesOf={(planId) => plans.find((p) => p.plan.id === planId)?.time.minutes} />

      {data.backupReminder && (
        <button className="backup-line" onClick={onOpenBackup}>
          <WarningIcon />
          <span>{data.backupReminder.everExported ? 'Ostatnia kopia ma ponad 30 dni' : 'Nie masz jeszcze kopii zapasowej'}</span>
          <span className="chevron" aria-hidden="true">
            ›
          </span>
        </button>
      )}

      <div className="card">
        <WeekGoalHead week={data.week} tick />
        {/* One week alone says nothing more than the number above. */}
        {data.weeks.filter((w) => w.count > 0).length > 1 && <WeekBars weeks={data.weeks} goal={data.week.workoutsPlanned} />}
      </div>

      {activities.length > 0 && (
        <section className="card today-card" aria-label="Aktywności na dziś">
          <div className="today-head">
            <h2>Na dziś</h2>
            <button className="icon-btn" aria-label="Zmień dni aktywności" onClick={onOpenActivities}>
              <CalendarIcon />
            </button>
          </div>
          {today.length > 0 ? (
            <ul className="list">
              {today.map(({ activity: a, done }) => (
                <ActivityRow key={a.id} activity={a} checked={done} />
              ))}
            </ul>
          ) : (
            <p className="muted small">Brak aktywności.</p>
          )}
        </section>
      )}
    </div>
  );
}

/** The plan to start: the planned one is chosen, another is one tap away in the row above. */
function StartCard({ data, minutesOf }: { data: TrainingHome; minutesOf: (planId: string) => number | undefined }) {
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { next, defaultPlan, otherPlans } = data;

  if (!defaultPlan)
    return (
      <div className="card">
        <h2>Plany są jeszcze puste</h2>
        <p className="muted">Dodaj ćwiczenia w zakładce Plan, żeby zacząć trening.</p>
      </div>
    );

  // The planned one first, the others in the order of their days.
  const choices = [...otherPlans].sort((a, b) => Number(b.plan.id === defaultPlan.id) - Number(a.plan.id === defaultPlan.id));
  const { plan, inQueue } = choices.find((c) => c.plan.id === pickedId) ?? choices[0]!;
  const when = !data.week.nextPlan
    ? 'Bez dnia'
    : !inQueue || !next
      ? 'Poza kolejką'
      : next.daysAway === 0
        ? 'Dziś'
        : `${next.daysAway === 1 ? 'Jutro' : `Za ${next.daysAway} dni`}, ${formatWeekdays([next.weekday])}`;
  const count = plan.items.length;

  async function start() {
    setError(null);
    try {
      await startWorkout(plan);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się rozpocząć treningu');
    }
  }

  return (
    <>
      {choices.length > 1 && (
        <div className="swipe-row plan-row" role="radiogroup" aria-label="Plan treningu">
          {choices.map(({ plan: p }) => (
            <button key={p.id} className={`chip ${p.id === plan.id ? 'on' : ''}`} role="radio" aria-checked={p.id === plan.id} onClick={() => setPickedId(p.id)}>
              {p.name}
            </button>
          ))}
        </div>
      )}
      <div className="card start-card">
        <h2>{/^plan\b/i.test(plan.name) ? plan.name : `Plan ${plan.name}`}</h2>
        <p className="muted">
          {/* A line may break only between the three parts. */}
          {[when, `${count} ${plural(count, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')}`, `ok. ${minutesOf(plan.id)} min`]
            .map((part) => part.replaceAll(' ', '\u00a0'))
            .join(' · ')}
        </p>
        <button className="btn" onClick={start}>
          Zacznij trening
        </button>
        {error && (
          <p className="error small" role="alert">
            {error}
          </p>
        )}
      </div>
    </>
  );
}

/**
 * Today's activity, ticked off with a tap. It flips immediately and is saved in the background;
 * if saving fails it flips back. Waiting for the database would feel like a missed tap.
 */
function ActivityRow({ activity: a, checked }: { activity: Activity; checked: boolean }) {
  const [on, setOn] = useState(checked);
  useEffect(() => setOn(checked), [checked]);

  async function toggle() {
    setOn(!on);
    try {
      await setActivityDone(a.id, !on);
    } catch {
      setOn(on);
    }
  }

  return (
    <li className="tap-row">
      <button aria-pressed={on} onClick={() => void toggle()}>
        <span>
          {a.name}
          {a.durationMin ? <span className="muted small"> {a.durationMin} min</span> : null}
        </span>
        <span className={`today-box ${on ? 'on' : ''}`} aria-hidden="true">
          {on ? '✓' : ''}
        </span>
      </button>
    </li>
  );
}

function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M3.5 10h17M8 2.8V7M16 2.8V7" />
    </svg>
  );
}
