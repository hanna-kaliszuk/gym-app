import { useEffect, useState, type ReactNode } from 'react';
import {
  setActivityDone,
  usePlanTimes,
  useTrainingHome,
  WEEKDAY_NAMES,
  type Activity,
  type TrainingHome,
} from '../../core';
import { WeekStrip } from '../charts/WeekStrip';
import { CheckIcon, Dialog, FileIcon, PencilIcon, PlayIcon, PlusIcon, WarningIcon } from '../components';
import { planFactParts, planTitle } from '../format';
import { useNow } from '../hooks';
import { SwipeRow } from '../SwipeRow';
import { ActivityForm, DeleteActivity, useDeleteActivity } from './ActivityWindows';
import { usePlanImport } from './ImportPlan';
import { NewPlan } from './plan/PlanWindows';
import { useStartWorkout } from './StartSheet';
import { WeekGoalHead } from './WeekGoalHead';

interface Links {
  onOpenBackup: () => void;
  /** Shows the workout: one just started, or the unfinished one. */
  onOpenWorkout: () => void;
  /** The first plan, made by hand: next its exercises, on its page. */
  onPlanCreated: (id: string) => void;
}

/** "Dziś", the start screen: is there a workout today, and what else is there to do. */
export function TrainingScreen(links: Links) {
  // The app can stay open overnight: "today" has to follow the clock.
  useNow(60_000);
  const data = useTrainingHome();
  // The plan exists a moment before its days are saved: the window stays until both are done.
  const [creating, setCreating] = useState(false);
  if (!data) return null;
  if (data.hasPlans && !creating) return <Home data={data} {...links} />;
  return (
    <>
      <FirstPlan onNew={() => setCreating(true)} />
      {creating && <NewPlan onCreated={links.onPlanCreated} onClose={() => setCreating(false)} />}
    </>
  );
}

/** Without any plan (the first launch, or all data deleted): the two ways to the first one. */
function FirstPlan({ onNew }: { onNew: () => void }) {
  const file = usePlanImport();
  return (
    <>
      <section className="start-card plan first-plan" aria-label="Pierwszy plan">
        <h2>Zacznij od planu</h2>
        <p>Bez niego nie zaczniesz treningu.</p>
        <p className="first-note" id="first-note">
          Polecane
        </p>
        <button className="btn action with-icon" aria-describedby="first-note" onClick={file.choose}>
          <FileIcon />
          Wczytaj z pliku .md
        </button>
        <button className="btn raised with-icon" onClick={onNew}>
          <PencilIcon />
          Stwórz własny plan
        </button>
        <div role="status">{file.error && <p className="error">{file.error}</p>}</div>
      </section>
      {/* Outside the card: its windows do not take over the look of the card. */}
      {file.ui}
    </>
  );
}

/** Start screen, meant to fit without scrolling: the week, today's workout, today's activities. */
function Home({ data, onOpenBackup, onOpenWorkout }: Links & { data: TrainingHome }) {
  const plans = usePlanTimes();
  const [asking, setAsking] = useState<Activity | null>(null);
  const { leaving, remove, error } = useDeleteActivity();
  if (!plans) return null;
  const today = data.todaysActivities;

  return (
    <>
      <div className="home">
        <section className="week" aria-label="Ten tydzień">
          <WeekGoalHead week={data.week} tick />
          <WeekStrip days={data.week.days} />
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

        <section className="today-list" aria-label="Dzisiejsze aktywności">
          <div className="today-head">
            <h2>Dzisiejsze aktywności</h2>
            <OtherActivity data={data} leaving={leaving} onDelete={remove} />
          </div>
          {today.length > 0 ? (
            <ul className="list surface-list">
              {today.map(({ activity: a, done }) => (
                <ActivityRow key={a.id} activity={a} checked={done} leaving={a.id === leaving} onSwipe={() => setAsking(a)} />
              ))}
            </ul>
          ) : (
            <p className="muted small">Brak aktywności.</p>
          )}
          {error}
        </section>
      </div>
      {asking && (
        <DeleteActivity
          activity={asking}
          onDelete={() => {
            setAsking(null);
            remove(asking);
          }}
          onClose={() => setAsking(null)}
        />
      )}
    </>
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
 * An activity, ticked off for today with a tap and deleted with a swipe. It flips immediately and is saved in the background;
 * if saving fails it flips back. Waiting for the database would feel like a missed tap.
 */
function ActivityRow({
  activity: a,
  checked,
  leaving,
  onSwipe,
}: {
  activity: Activity;
  checked: boolean;
  leaving: boolean;
  onSwipe: () => void;
}) {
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
    <SwipeRow leaving={leaving} onSwipe={onSwipe}>
      <button aria-pressed={on} onClick={() => void toggle()}>
        <span className="activity-mark" aria-hidden="true">
          <span>
            <CheckIcon />
          </span>
        </span>
        <span className="activity-name">{a.name}</span>
        {a.durationMin ? <span className="activity-time"> {a.durationMin} min</span> : null}
      </button>
    </SwipeRow>
  );
}

/**
 * The plus: ticks off activities that are not scheduled today (their days stay as they are), or
 * adds a new one. What is ticked stays on this list until the window is closed.
 */
function OtherActivity({ data, leaving, onDelete }: { data: TrainingHome; leaving: string | null; onDelete: (activity: Activity) => void }) {
  const [step, setStep] = useState<'pick' | 'new' | null>(null);
  const [listed, setListed] = useState<string[]>([]);
  const [asking, setAsking] = useState<Activity | null>(null);
  const close = () => setStep(null);
  const all = [...data.todaysActivities, ...data.otherActivities.map((activity) => ({ activity, done: false }))];
  const shown = listed.flatMap((id) => all.find((x) => x.activity.id === id) ?? []);

  return (
    <>
      <button
        className="icon-btn"
        aria-label="Dodaj inną aktywność"
        onClick={() => {
          setListed(data.otherActivities.map((a) => a.id));
          setStep(data.otherActivities.length > 0 ? 'pick' : 'new');
        }}
      >
        <span>
          <PlusIcon />
        </span>
      </button>
      {step === 'pick' && !asking && (
        <Dialog label="Dodaj kolejną aktywność" className="window" onClose={close}>
          <h2>Dodaj kolejną aktywność</h2>
          <ul className="list surface-list">
            {shown.map(({ activity: a, done }) => (
              <ActivityRow key={a.id} activity={a} checked={done} leaving={a.id === leaving} onSwipe={() => setAsking(a)} />
            ))}
            <li className="tap-row">
              <button className="add-row" onClick={() => setStep('new')}>
                <PlusIcon />
                Nowa aktywność
              </button>
            </li>
          </ul>
          <button className="btn secondary" onClick={close}>
            Gotowe
          </button>
        </Dialog>
      )}
      {asking && (
        <DeleteActivity
          activity={asking}
          onDelete={() => {
            setAsking(null);
            onDelete(asking);
          }}
          onClose={() => setAsking(null)}
        />
      )}
      {step === 'new' && <ActivityForm today onClose={close} />}
    </>
  );
}
