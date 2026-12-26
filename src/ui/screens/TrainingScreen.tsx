import { useEffect, useState } from 'react';
import { setActivityDone, startWorkout, useTrainingHome, WEEKDAY_NAMES, type Activity, type Plan, type TrainingHome } from '../../core';
import { WeekBars } from '../charts/WeekBars';
import { formatResult } from '../format';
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

  const { week: s, next, defaultPlan } = data;

  async function start(plan: Plan) {
    setError(null);
    try {
      await startWorkout(plan);
      setPicking(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się rozpocząć treningu');
    }
  }

  return (
    <>
      {data.backupReminder && (
        <div className="notice" role="status">
          <p>
            {data.backupReminder.everExported ? 'Ostatnia kopia zapasowa ma ponad 30 dni.' : 'Nie masz jeszcze kopii zapasowej.'} Zrób kopię,
            żeby nie stracić historii i zdjęć.
          </p>
          <button className="btn secondary" onClick={onOpenSettings}>
            Przejdź do kopii zapasowej
          </button>
        </div>
      )}
      <div className="card">
        <h2>Następny trening</h2>
        {next ? (
          <p>
            <strong>{next.daysAway === 0 ? 'Dziś' : next.daysAway === 1 ? 'Jutro' : `Za ${next.daysAway} dni`}</strong>{' '}
            <span className="muted">({WEEKDAY_NAMES[next.weekday]})</span> — plan <strong>{next.planName}</strong>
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
            {data.otherPlans.map(({ plan: p, inQueue }) => (
              <li key={p.id}>
                <span>
                  {p.name}{' '}
                  <span className="muted small">
                    {p.weekday === null ? 'bez dnia' : WEEKDAY_NAMES[p.weekday]}
                    {inQueue ? ' · w kolejce' : ' · poza kolejką'}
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

      <OverallProgress weeks={data.weeks} records={data.records} onOpenExercise={onOpenExercise} />

      {data.todaysActivities.length > 0 && (
        <div className="card">
          <h2>Aktywności na dziś</h2>
          <ul className="list">
            {data.todaysActivities.map(({ activity: a, done }) => (
              <ActivityRow key={a.id} activity={a} checked={done} />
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
  weeks: TrainingHome['weeks'];
  records: TrainingHome['records'];
  onOpenExercise: (id: string) => void;
}) {
  if (weeks.every((w) => w.count === 0)) return null;
  return (
    <div className="card">
      <h2>Progres</h2>
      <p className="muted small">Treningi w ostatnich 8 tygodniach</p>
      <WeekBars periods={weeks.map((w) => ({ start: w.weekStart, count: w.count }))} />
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
    try {
      await setActivityDone(a.id, value);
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
