import { useEffect, useState, type ReactNode } from 'react';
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
import { CheckIcon, Dialog, PlayIcon, WarningIcon } from '../components';
import { planFactParts, planTitle } from '../format';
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
      <StartCard look="plan" title={planTitle(activeWorkout.planName)} lines={['Trening w toku']}>
        <button className="btn start-btn" aria-label="Wróć do treningu" onClick={onOpenWorkout}>
          <PlayIcon />
          Wróć
        </button>
      </StartCard>
    );

  if (!plan) return <StartCard title="Plany są jeszcze puste" lines={['Dodaj ćwiczenia w zakładce Plany, żeby zacząć trening.']} />;

  if (today === 'todo')
    return (
      <StartCard look="plan" title={planTitle(plan.name)} lines={planFactParts(plan, minutes)}>
        <button className="btn start-btn" aria-label="Zacznij trening" onClick={() => void start(plan)}>
          <PlayIcon />
          Zacznij
        </button>
        {error && (
          <p className="error small" role="alert">
            {error}
          </p>
        )}
      </StartCard>
    );

  if (today === 'unplanned')
    return (
      <StartCard
        title="Żaden plan nie ma dnia"
        lines={['Trening zaczniesz okrągłym przyciskiem na dole. Dni ustawisz w Ustawieniach.']}
      />
    );

  const next = data.next ? [nextWorkout(data.next)] : [];
  if (today === 'rest') return <StartCard look="rest" title="Dziś wolne" lines={next} />;
  return (
    <StartCard look="done" title="Trening zrobiony" lines={next}>
      <span className="start-tick">
        <CheckIcon />
      </span>
    </StartCard>
  );
}

/** `look`: a plan (large name), done (green), a day off (sand); without it, a plain message. */
function StartCard({ look, title, lines, children }: { look?: 'plan' | 'done' | 'rest'; title: string; lines: string[]; children?: ReactNode }) {
  return (
    <section className={`start-card ${look ?? ''}`} aria-label="Dzisiejszy trening">
      <div className="start-text">
        <h2>{title}</h2>
        {lines.length > 0 && (
          <p className={look === 'done' || look === 'rest' ? '' : 'muted'}>
            {lines.map((line) => (
              <span key={line} className="start-line">
                {line}
              </span>
            ))}
          </p>
        )}
      </div>
      {children}
    </section>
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
        <span className="activity-mark" aria-hidden="true">
          <span>
            <CheckIcon />
          </span>
        </span>
        <span className="activity-name">{a.name}</span>
        {a.durationMin ? <span className="activity-time"> {a.durationMin} min</span> : null}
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
        <span>
          <PlusIcon />
        </span>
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
