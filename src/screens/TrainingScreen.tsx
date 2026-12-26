import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db } from '../db/db';
import { startSession } from '../db/repo';
import type { Activity, Plan } from '../db/types';
import { dateKey, startOfDay, weekdayOf, WEEKDAY_NAMES } from '../domain/dates';
import { nextTrainingDate, queueCycle } from '../domain/queue';
import { workoutsPerWeek, weekSummary } from '../domain/weekSummary';
import { latestPerExercise, recentRecords } from '../domain/progress';
import { WeekBars } from '../charts/WeekBars';
import { formatResult } from '../format';
import { backupReminderDue, LAST_EXPORT_KEY, oldestDataAt } from '../backup/backup';
import { ImportPlan } from './ImportPlan';
import { ActiveWorkout } from './workout/ActiveWorkout';
import { WorkoutSummary } from './workout/WorkoutSummary';

export function TrainingScreen({
  onOpenExercise,
  onOpenSettings,
}: {
  onOpenExercise: (exerciseId: string) => void;
  onOpenSettings: () => void;
}) {
  const [summaryId, setSummaryId] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const data = useLiveQuery(async () => ({
    plans: await db.plans.toArray(),
    sessions: await db.sessions.toArray(),
    activities: await db.activities.toArray(),
    checks: await db.activityChecks.toArray(),
    exercises: await db.exercises.toArray(),
    sets: await db.sets.toArray(),
    lastExport: ((await db.settings.get(LAST_EXPORT_KEY))?.value as number | undefined) ?? null,
    oldest: await oldestDataAt(db),
  }));
  if (!data) return null;

  if (summaryId) return <WorkoutSummary sessionId={summaryId} onClose={() => setSummaryId(null)} />;

  // An unfinished workout is resumed automatically (e.g. after closing the app).
  const active = data.sessions.find((s) => s.status === 'active');
  if (active) return <ActiveWorkout session={active} onFinished={setSummaryId} />;

  if (data.plans.length === 0) {
    return (
      <div className="card">
        <h2>Zacznij od planu</h2>
        <p className="muted">Zaimportuj plan z pliku .md albo utwórz go w zakładce Plan.</p>
        <ImportPlan />
      </div>
    );
  }

  const now = new Date();
  const s = weekSummary(data.plans, data.sessions, data.activities, data.checks, now);
  const next = nextTrainingDate(data.plans, data.sessions, now);
  const days = next ? Math.round((next.getTime() - startOfDay(now).getTime()) / 86_400_000) : null;
  const today = weekdayOf(now);
  const todays = data.activities.filter((a) => !a.archived && a.weekdays.includes(today));
  const checked = new Set(data.checks.filter((c) => c.date === dateKey(now)).map((c) => c.activityId));
  const startable = data.plans.filter((p) => p.items.length > 0);
  const defaultPlan = s.nextPlan && s.nextPlan.items.length > 0 ? s.nextPlan : startable[0];
  const others = [...queueCycle(startable), ...startable.filter((p) => p.weekday === null)];

  async function start(plan: Plan) {
    setError(null);
    try {
      await startSession(db, plan);
      setPicking(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się rozpocząć treningu');
    }
  }

  return (
    <>
      {backupReminderDue(data.lastExport, data.oldest, now.getTime()) && (
        <div className="notice" role="status">
          <p>
            {data.lastExport ? 'Ostatnia kopia zapasowa ma ponad 30 dni.' : 'Nie masz jeszcze kopii zapasowej.'} Zrób kopię,
            żeby nie stracić historii i zdjęć.
          </p>
          <button className="btn secondary" onClick={onOpenSettings}>
            Przejdź do kopii zapasowej
          </button>
        </div>
      )}
      <div className="card">
        <h2>Następny trening</h2>
        {next && days !== null ? (
          <p>
            <strong>{days === 0 ? 'Dziś' : days === 1 ? 'Jutro' : `Za ${days} dni`}</strong>{' '}
            <span className="muted">({WEEKDAY_NAMES[weekdayOf(next)]})</span> — plan <strong>{s.nextPlan?.name}</strong>
          </p>
        ) : (
          <p className="muted">Żaden plan nie ma przypisanego dnia.</p>
        )}
        {defaultPlan && (
          <button className="btn big" onClick={() => start(defaultPlan)}>
            Zacznij trening — {defaultPlan.name}
          </button>
        )}
        <button className="btn secondary" onClick={() => setPicking(!picking)}>
          {picking ? 'Ukryj' : 'Inny plan…'}
        </button>
        {picking && (
          <ul className="list">
            {others.map((p) => (
              <li key={p.id}>
                <span>
                  {p.name}{' '}
                  <span className="muted small">
                    {p.weekday === null ? 'bez dnia' : WEEKDAY_NAMES[p.weekday]}
                    {p.id === s.nextPlan?.id ? ' · w kolejce' : ' · poza kolejką'}
                  </span>
                </span>
                <button className="link" onClick={() => start(p)}>Zacznij</button>
              </li>
            ))}
          </ul>
        )}
        {error && <p className="error small">{error}</p>}
      </div>

      <div className="card">
        <h2>Ten tydzień</h2>
        <ul className="list">
          <li><span>Treningi</span><strong>{s.workoutsDone} / {s.workoutsPlanned}</strong></li>
          <li><span>Aktywności</span><strong>{s.activitiesDone} / {s.activitiesPlanned}</strong></li>
          <li><span>Następny w kolejce</span><strong>{s.nextPlan?.name ?? '—'}</strong></li>
        </ul>
      </div>

      <OverallProgress
        weeks={workoutsPerWeek(data.sessions, 8, now)}
        records={latestPerExercise(recentRecords(data.exercises, data.sets, data.sessions, now.getTime() - 30 * 86_400_000)).slice(0, 5)}
        onOpenExercise={onOpenExercise}
      />

      {todays.length > 0 && (
        <div className="card">
          <h2>Aktywności na dziś</h2>
          <ul className="list">
            {todays.map((a) => (
              <ActivityRow key={a.id} activity={a} checked={checked.has(a.id)} />
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

const RECORD_DATE = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short' });

/** Spec §4: workouts in the last weeks and new records, each opening that exercise's progress. */
function OverallProgress({
  weeks,
  records,
  onOpenExercise,
}: {
  weeks: ReturnType<typeof workoutsPerWeek>;
  records: ReturnType<typeof recentRecords>;
  onOpenExercise: (id: string) => void;
}) {
  if (weeks.every((w) => w.count === 0)) return null;
  return (
    <div className="card">
      <h2>Progres</h2>
      <p className="muted small">Treningi w ostatnich 8 tygodniach</p>
      <WeekBars weeks={weeks} />
      <h3 className="subhead">Nowe rekordy (30 dni)</h3>
      {records.length === 0 ? (
        <p className="muted small">Brak nowych rekordów — jeszcze.</p>
      ) : (
        <ul className="list">
          {records.map(({ exercise, set }) => (
            <li key={set.id}>
              <span>
                {exercise.name}
                <br />
                <span className="muted small">
                  {formatResult(exercise.type, set)} · {RECORD_DATE.format(set.endedAt)}
                </span>
              </span>
              <button className="link" onClick={() => onOpenExercise(exercise.id)}>
                Postęp
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Today's activity check-off. The box flips immediately (optimistic) and is saved in the
 * background; if saving fails it flips back. Without this, a controlled checkbox snaps back
 * until the database round-trip finishes, which feels like a missed tap on a slow phone.
 */
function ActivityRow({ activity: a, checked }: { activity: Activity; checked: boolean }) {
  const [on, setOn] = useState(checked);
  useEffect(() => setOn(checked), [checked]);

  async function toggle(value: boolean) {
    setOn(value);
    const date = dateKey(new Date());
    try {
      if (value) await db.activityChecks.put({ activityId: a.id, date, checkedAt: Date.now() });
      else await db.activityChecks.delete([a.id, date]);
    } catch {
      setOn(!value);
    }
  }

  return (
    <li>
      <label className="toggle" style={{ width: '100%' }}>
        <span>
          {a.name}
          {a.durationMin ? <span className="muted"> ({a.durationMin} min)</span> : null}
        </span>
        <input type="checkbox" checked={on} onChange={(e) => void toggle(e.target.checked)} />
      </label>
    </li>
  );
}
