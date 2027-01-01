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
import { useNow, useReturnScroll } from '../hooks';
import { SwipeRow } from '../SwipeRow';
import { ActivityForm, DeleteActivity, useDeleteActivity } from './ActivityWindows';
import { DayWindow } from './DayWindow';
import { GoalNote } from './GoalNote';
import { usePlanImport } from './ImportPlan';
import { PlanCreator, type NewPlanStart } from './plan/CreatePlan';
import { HistoryPages, historyPageName, type HistoryPage } from './progress/HistoryPages';
import { PastWorkout } from './progress/PastWorkout';
import { Reminders } from './Reminders';
import { useStartWorkout } from './StartSheet';
import { WeekGoalHead } from './WeekGoalHead';

interface Links {
  onOpenBackup: () => void;
  /** Shows the workout: one just started, or the unfinished one. */
  onOpenWorkout: () => void;
  /** The goal of the body, in „Postępy”. */
  onOpenGoal: () => void;
}

/** "Dziś", the start screen: is there a workout today, and what else is there to do. */
export function TrainingScreen(links: Links) {
  // The app can stay open overnight: "today" has to follow the clock.
  useNow(60_000);
  const data = useTrainingHome();
  const [creating, setCreating] = useState<NewPlanStart | null>(null);
  // The open day of the week strip, 'YYYY-MM-DD'. Kept here, so that it is open again after coming back from a page.
  const [day, setDay] = useState<string | null>(null);
  const [trail, setTrail] = useState<HistoryPage[]>([]);
  /** The plan of a workout being added to that day. */
  const [adding, setAdding] = useState<string | null>(null);
  useReturnScroll(trail.length > 0 ? historyPageName(trail) : adding ? `past ${adding}` : 'start');

  if (trail.length > 0) return <HistoryPages trail={trail} onTrail={setTrail} months={3} backLabel="Dziś" />;
  if (day && adding) return <PastWorkout planId={adding} date={day} onDone={() => setAdding(null)} />;
  if (!data) return null;
  return (
    <PlanCreator creating={creating} onClose={() => setCreating(null)}>
      {data.hasPlans ? <Home data={data} onOpenDay={setDay} {...links} /> : <FirstPlan onNew={() => setCreating({})} />}
      {day && (
        <DayWindow
          key={day}
          date={day}
          onOpenWorkout={(id) => setTrail([{ kind: 'workout', id, openId: null, card: 0 }])}
          onAddWorkout={setAdding}
          onClose={() => setDay(null)}
        />
      )}
    </PlanCreator>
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
        <button className="btn action with-icon" onClick={file.choose}>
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

/** Start screen, meant to fit without scrolling: what is due, the week, today's workout, today's activities, news about the goal. */
function Home({ data, onOpenDay, onOpenBackup, onOpenWorkout, onOpenGoal }: Links & { data: TrainingHome; onOpenDay: (date: string) => void }) {
  const plans = usePlanTimes();
  const [asking, setAsking] = useState<Activity | null>(null);
  const [adding, setAdding] = useState(false);
  const { leaving, remove, error } = useDeleteActivity();
  if (!plans) return null;
  const today = data.todaysActivities;

  return (
    <>
      <div className="home">
        <Reminders />
        <section className="week" aria-label="Ten tydzień">
          <WeekGoalHead week={data.week} tick />
          <WeekStrip days={data.week.days} onOpen={onOpenDay} />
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
          <ul className="list surface-list activity-list">
            {today.map(({ activity: a, done }) => (
              <ActivityRow key={a.id} activity={a} checked={done} leaving={a.id === leaving} onDelete={() => setAsking(a)} />
            ))}
            <AddRow onClick={() => setAdding(true)}>Dodaj aktywność</AddRow>
          </ul>
          {adding && <OtherActivity data={data} leaving={leaving} onDelete={remove} onClose={() => setAdding(false)} />}
          {error}
        </section>

        <GoalNote onOpen={onOpenGoal} />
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
function TodayWorkout({ data, minutes, onOpenWorkout }: { data: TrainingHome; minutes: number | null | undefined; onOpenWorkout: () => void }) {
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
        lines={['Trening zaczniesz okrągłym przyciskiem na dole. Dni ustawisz w zakładce Plany.']}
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
  onDelete,
}: {
  activity: Activity;
  checked: boolean;
  leaving: boolean;
  onDelete: () => void;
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
    <SwipeRow leaving={leaving} onDelete={onDelete}>
      <button aria-pressed={on} onClick={() => void toggle()}>
        <span className="activity-name">{a.name}</span>
        {a.durationMin ? <span className="activity-time"> {a.durationMin} min</span> : null}
        <span className="activity-mark" aria-hidden="true">
          <span>
            <CheckIcon />
          </span>
        </span>
      </button>
    </SwipeRow>
  );
}

/** The last row of a list of activities. */
function AddRow({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <li className="tap-row">
      <button className="add-row" onClick={onClick}>
        <PlusIcon />
        {children}
      </button>
    </li>
  );
}

/**
 * „Dodaj aktywność”: ticks off activities that are not scheduled today (their days stay as they are), or
 * adds a new one. What is ticked stays on this list until the window is closed.
 */
function OtherActivity({
  data,
  leaving,
  onDelete,
  onClose,
}: {
  data: TrainingHome;
  leaving: string | null;
  onDelete: (activity: Activity) => void;
  onClose: () => void;
}) {
  // As it was when the window opened.
  const [listed] = useState(() => data.otherActivities.map((a) => a.id));
  const [step, setStep] = useState<'pick' | 'new'>(listed.length > 0 ? 'pick' : 'new');
  const [asking, setAsking] = useState<Activity | null>(null);
  const all = [...data.todaysActivities, ...data.otherActivities.map((activity) => ({ activity, done: false }))];
  const shown = listed.flatMap((id) => all.find((x) => x.activity.id === id) ?? []);

  if (step === 'new') return <ActivityForm today onClose={onClose} />;
  if (asking)
    return (
      <DeleteActivity
        activity={asking}
        onDelete={() => {
          setAsking(null);
          onDelete(asking);
        }}
        onClose={() => setAsking(null)}
      />
    );
  return (
    <Dialog label="Dodaj kolejną aktywność" className="window" onClose={onClose}>
      <h2>Dodaj kolejną aktywność</h2>
      <ul className="list surface-list activity-list">
        {shown.map(({ activity: a, done }) => (
          <ActivityRow key={a.id} activity={a} checked={done} leaving={a.id === leaving} onDelete={() => setAsking(a)} />
        ))}
        <AddRow onClick={() => setStep('new')}>Nowa aktywność</AddRow>
      </ul>
      <button className="btn secondary" onClick={onClose}>
        Gotowe
      </button>
    </Dialog>
  );
}
