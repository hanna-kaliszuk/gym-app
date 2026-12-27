import { useEffect, useState } from 'react';
import {
  addOneOffActivity,
  dateKey,
  setActivityDone,
  usePlanTimes,
  useTrainingHome,
  useWorkoutHistory,
  WEEKDAY_NAMES,
  type Activity,
  type TrainingHome,
} from '../../core';
import { WeekStrip } from '../charts/WeekStrip';
import { Dialog, WarningIcon } from '../components';
import { planFacts, planTitle } from '../format';
import { useNow } from '../hooks';
import { ImportPlan } from './ImportPlan';
import { useStartWorkout } from './StartSheet';
import { WeekGoalHead } from './WeekGoalHead';
import { ActivitySheet } from './settings/ActivitiesEditor';

interface Links {
  onOpenBackup: () => void;
  /** Shows the workout: one just started, or the unfinished one. */
  onOpenWorkout: () => void;
}

/** "Dziś", the start screen: is there a workout today, and what else is there to do. */
export function TrainingScreen(links: Links) {
  // The app can stay open overnight: "today" has to follow the clock.
  useNow(60_000);
  const data = useTrainingHome();
  if (!data) return null;

  if (!data.hasPlans) {
    return (
      <div className="card">
        <h2>Zacznij od planu</h2>
        <p className="muted">Zaimportuj plan z pliku .md albo utwórz go w zakładce Plany.</p>
        <ImportPlan />
      </div>
    );
  }

  return <Home data={data} {...links} />;
}

/** Start screen, meant to fit without scrolling: the week, today's workout, today's activities. */
function Home({ data, onOpenBackup, onOpenWorkout }: Links & { data: TrainingHome }) {
  const plans = usePlanTimes();
  const history = useWorkoutHistory();
  if (!plans || !history) return null;
  const today = data.todaysActivities;
  const trained = new Set(history.filter((h) => h.setCount > 0).map((h) => dateKey(new Date(h.session.startedAt))));

  return (
    <div className="home">
      <section className="week" aria-label="Ten tydzień">
        <WeekGoalHead week={data.week} tick />
        <WeekStrip now={new Date()} trained={trained} planned={new Set(plans.flatMap(({ plan }) => plan.weekdays))} />
      </section>

      <TodayWorkout
        data={data}
        minutes={plans.find((p) => p.plan.id === data.defaultPlan?.id)?.time.minutes}
        onOpenWorkout={onOpenWorkout}
      />

      {data.backupReminder && (
        <button className="backup-line" onClick={onOpenBackup}>
          <WarningIcon />
          <span>{data.backupReminder.everExported ? 'Ostatnia kopia ma ponad 30 dni' : 'Nie masz jeszcze kopii zapasowej'}</span>
          <span className="chevron" aria-hidden="true">
            ›
          </span>
        </button>
      )}

      <section className="today-list" aria-label="Aktywności na dziś">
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

/** The one thing this screen is about. Another plan, on any day: the round button at the bottom. */
function TodayWorkout({ data, minutes, onOpenWorkout }: { data: TrainingHome; minutes: number | undefined; onOpenWorkout: () => void }) {
  const { start, error } = useStartWorkout(onOpenWorkout);
  const { activeWorkout, defaultPlan: plan, today } = data;

  if (activeWorkout)
    return (
      <div className="card start-card">
        <h2>Trening w toku</h2>
        <p className="muted">{planTitle(activeWorkout.planName)}</p>
        <button className="btn" onClick={onOpenWorkout}>
          Wróć do treningu
        </button>
      </div>
    );

  if (!plan)
    return (
      <div className="card start-card">
        <h2>Plany są jeszcze puste</h2>
        <p className="muted">Dodaj ćwiczenia w zakładce Plany, żeby zacząć trening.</p>
      </div>
    );

  if (today === 'todo')
    return (
      <div className="card start-card">
        <h2>{planTitle(plan.name)}</h2>
        <p className="muted">{planFacts(plan, minutes)}</p>
        <button className="btn" onClick={() => void start(plan)}>
          Zacznij trening
        </button>
        {error && (
          <p className="error small" role="alert">
            {error}
          </p>
        )}
      </div>
    );

  if (today === 'unplanned')
    return (
      <div className="card start-card">
        <h2>Żaden plan nie ma dnia</h2>
        <p className="muted">Trening zaczniesz okrągłym przyciskiem na dole. Dni ustawisz w Ustawieniach.</p>
      </div>
    );

  return (
    <div className={`card start-card ${today === 'done' ? 'done' : ''}`}>
      <h2>
        {today === 'done' ? (
          <>
            <span aria-hidden="true">✓ </span>Trening na dziś zrobiony
          </>
        ) : (
          'Dziś wolne'
        )}
      </h2>
      {data.next && <p className={today === 'done' ? '' : 'muted'}>{nextWorkout(data.next)}</p>}
    </div>
  );
}

/** "Następny: Plan B, wtorek". */
function nextWorkout({ daysAway, weekday, planName }: NonNullable<TrainingHome['next']>): string {
  const day = daysAway === 1 ? 'jutro' : daysAway === 7 ? 'za tydzień' : WEEKDAY_NAMES[weekday];
  return `Następny: ${planName ? `${planTitle(planName)}, ` : ''}${day}`;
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
