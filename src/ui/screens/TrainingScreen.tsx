import { useEffect, useState } from 'react';
import {
  addOneOffActivity,
  dateKey,
  plural,
  setActivityDone,
  startWorkout,
  usePlanTimes,
  useTrainingHome,
  useWorkoutHistory,
  type Activity,
  type TrainingHome,
} from '../../core';
import { WeekBars } from '../charts/WeekBars';
import { WeekStrip } from '../charts/WeekStrip';
import { Dialog, WarningIcon } from '../components';
import { formatWeekdays } from '../format';
import { useNow } from '../hooks';
import { ImportPlan } from './ImportPlan';
import { WeekGoalHead } from './WeekGoalHead';
import { ActivitySheet } from './settings/ActivitiesEditor';
import { ActiveWorkout } from './workout/ActiveWorkout';
import { WorkoutSummary } from './workout/WorkoutSummary';

interface Links {
  onOpenBackup: () => void;
}

export function TrainingScreen(links: Links) {
  const [summaryId, setSummaryId] = useState<string | null>(null);
  // The app can stay open overnight: "today" has to follow the clock.
  useNow(60_000);
  const data = useTrainingHome();
  if (!data) return null;

  if (summaryId) return <WorkoutSummary sessionId={summaryId} onClose={() => setSummaryId(null)} />;

  // An unfinished workout is resumed automatically (e.g. after closing the app).
  if (data.activeWorkout)
    return <ActiveWorkout session={data.activeWorkout} onFinished={setSummaryId} />;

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
function Home({ data, onOpenBackup }: Links & { data: TrainingHome }) {
  const plans = usePlanTimes();
  const history = useWorkoutHistory();
  if (!plans || !history) return null;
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

      <section className="card today-card" aria-label="Aktywności na dziś">
        <div className="today-head">
          <h2>Na dziś</h2>
          <OtherActivity activities={data.otherActivities} />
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

/**
 * The plus: ticks off an activity that is not scheduled today (its days stay as they are), or adds
 * a new one: only for today, or a regular one in the same window as in settings.
 */
function OtherActivity({ activities }: { activities: Activity[] }) {
  const [step, setStep] = useState<'pick' | 'kind' | 'once' | 'regular' | null>(null);
  const [error, setError] = useState(false);
  const close = () => setStep(null);

  async function pick(activityId: string) {
    try {
      await setActivityDone(activityId, true);
      close();
    } catch {
      setError(true);
    }
  }

  return (
    <>
      <button
        className="icon-btn"
        aria-label="Dodaj inną aktywność"
        onClick={() => {
          setError(false);
          setStep(activities.length > 0 ? 'pick' : 'kind');
        }}
      >
        <PlusIcon />
      </button>
      {step === 'pick' && (
        <Dialog label="Inna aktywność" className="sheet" onClose={close}>
          <h2>Co dziś zrobione?</h2>
          <ul className="list">
            {activities.map((a) => (
              <li key={a.id} className="tap-row">
                <button onClick={() => void pick(a.id)}>
                  <span>
                    {a.name}
                    {a.durationMin ? <span className="muted small"> {a.durationMin} min</span> : null}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {error && (
            <p className="error small" role="alert">
              Nie udało się zapisać. Spróbuj jeszcze raz.
            </p>
          )}
          <button className="btn secondary" onClick={() => setStep('kind')}>
            Dodaj +
          </button>
          <button className="btn quiet" onClick={close}>
            Anuluj
          </button>
        </Dialog>
      )}
      {step === 'kind' && (
        <Dialog label="Dodaj aktywność" className="sheet" onClose={close}>
          <h2>Jak dodać nową aktywność?</h2>
          <button className="btn secondary" onClick={() => setStep('once')}>
            Jednorazowo, tylko dziś
          </button>
          <button className="btn secondary" onClick={() => setStep('regular')}>
            Jako stałą, w wybrane dni
          </button>
          <button className="btn quiet" onClick={close}>
            Anuluj
          </button>
        </Dialog>
      )}
      {step === 'once' && <OneOffSheet onClose={close} />}
      {step === 'regular' && <ActivitySheet onClose={close} />}
    </>
  );
}

/** A new activity only for today, ticked off at once. */
function OneOffSheet({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('');
  const [duration, setDuration] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true); // a double tap must not add it twice
    try {
      const err = await addOneOffActivity({ name, ...(duration.trim() === '' ? {} : { durationMin: Number(duration) }) });
      if (!err) return onClose();
      setError(err);
    } catch {
      setError('Nie udało się zapisać');
    }
    setSaving(false);
  }

  return (
    <Dialog label="Aktywność na dziś" className="sheet" onClose={onClose}>
      <div className="form">
        <h2>Aktywność na dziś</h2>
        <label className="field">
          <span>Nazwa</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">
          <span>Czas (min)</span>
          <input className="input" inputMode="numeric" placeholder="opcjonalnie" value={duration} onChange={(e) => setDuration(e.target.value)} />
        </label>
        {error && (
          <p className="error small" role="alert">
            {error}
          </p>
        )}
        <div className="row">
          <button className="btn" disabled={saving} onClick={() => void save()}>
            Zapisz
          </button>
          <button className="btn secondary" onClick={onClose}>
            Anuluj
          </button>
        </div>
      </div>
    </Dialog>
  );
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}
