import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { dateKey, startOfDay, weekdayOf, WEEKDAY_NAMES } from '../domain/dates';
import { nextTrainingDate } from '../domain/queue';
import { weekSummary } from '../domain/weekSummary';
import { ImportPlan } from './ImportPlan';

/** Stage 1: summary + empty state. The active workout comes in stage 2. */
export function TrainingScreen() {
  const data = useLiveQuery(async () => ({
    plans: await db.plans.toArray(),
    sessions: await db.sessions.toArray(),
    activities: await db.activities.toArray(),
    checks: await db.activityChecks.toArray(),
  }));
  if (!data) return null;

  if (data.plans.length === 0) {
    return (
      <div className="card">
        <h2>Zacznij od planu</h2>
        <p className="muted">Zaimportuj plan z pliku .md albo dodaj go ręcznie w zakładce Plan.</p>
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

  return (
    <>
      <div className="card">
        <h2>Ten tydzień</h2>
        <ul className="list">
          <li>
            <span>Treningi</span>
            <strong>
              {s.workoutsDone} / {s.workoutsPlanned}
            </strong>
          </li>
          <li>
            <span>Aktywności</span>
            <strong>
              {s.activitiesDone} / {s.activitiesPlanned}
            </strong>
          </li>
          <li>
            <span>Następny w kolejce</span>
            <strong>{s.nextPlan?.name ?? '—'}</strong>
          </li>
        </ul>
      </div>

      <div className="card">
        <h2>Następny trening</h2>
        {next && days !== null ? (
          <p>
            <strong>{days === 0 ? 'Dziś' : days === 1 ? 'Jutro' : `Za ${days} dni`}</strong>{' '}
            <span className="muted">({WEEKDAY_NAMES[weekdayOf(next)]})</span> — plan {s.nextPlan?.name}
          </p>
        ) : (
          <p className="muted">Żaden plan nie ma przypisanego dnia.</p>
        )}
        <button className="btn" disabled title="Etap 2">
          Zacznij trening
        </button>
        <p className="muted small">Aktywny trening pojawi się w etapie 2.</p>
      </div>

      {todays.length > 0 && (
        <div className="card">
          <h2>Aktywności na dziś</h2>
          <ul className="list">
            {todays.map((a) => (
              <li key={a.id}>
                <label className="toggle" style={{ width: '100%' }}>
                  <span>
                    {a.name}
                    {a.durationMin ? <span className="muted"> ({a.durationMin} min)</span> : null}
                  </span>
                  <input
                    type="checkbox"
                    checked={checked.has(a.id)}
                    onChange={(e) => {
                      const date = dateKey(new Date());
                      if (e.target.checked) void db.activityChecks.put({ activityId: a.id, date, checkedAt: Date.now() });
                      else void db.activityChecks.delete([a.id, date]);
                    }}
                  />
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
