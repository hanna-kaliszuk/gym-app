import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db } from '../db/db';
import { startSession } from '../db/repo';
import type { Activity, Plan } from '../db/types';
import { dateKey, startOfDay, weekdayOf, WEEKDAY_NAMES } from '../domain/dates';
import { nextTrainingDate, queueCycle } from '../domain/queue';
import { weekSummary } from '../domain/weekSummary';
import { ImportPlan } from './ImportPlan';
import { ActiveWorkout } from './workout/ActiveWorkout';
import { WorkoutSummary } from './workout/WorkoutSummary';

export function TrainingScreen() {
  const [summaryId, setSummaryId] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const data = useLiveQuery(async () => ({
    plans: await db.plans.toArray(),
    sessions: await db.sessions.toArray(),
    activities: await db.activities.toArray(),
    checks: await db.activityChecks.toArray(),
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
