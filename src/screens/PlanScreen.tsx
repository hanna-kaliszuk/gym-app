import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { proposeTarget } from '../db/repo';
import type { Exercise, Target } from '../db/types';
import { WEEKDAY_NAMES } from '../domain/dates';
import { formatNumber } from '../domain/numbers';
import { queueCycle } from '../domain/queue';

const TYPE_LABEL: Record<Exercise['type'], string> = {
  weight: 'ciężar',
  assisted: 'wspomaganie',
  bodyweight: 'powtórzenia',
  time: 'czas',
};

export function formatTarget(ex: Exercise, t: Target): string {
  const unit = ex.type === 'time' ? 's' : '';
  const value = `${t.value}${unit}`;
  if (t.load === null) return `? kg × ${value}`;
  if ((ex.type === 'bodyweight' || ex.type === 'time') && t.load === 0) return value;
  const prefix = ex.type === 'assisted' ? 'wsp. ' : '';
  return `${prefix}${formatNumber(t.load)} kg × ${value}`;
}

/** Stage 1: read-only view of plans with the proposed targets. Editing comes in stage 3. */
export function PlanScreen() {
  const data = useLiveQuery(async () => {
    const plans = await db.plans.toArray();
    const exercises = await db.exercises.toArray();
    const targets = new Map<string, Target>();
    for (const ex of exercises) targets.set(ex.id, await proposeTarget(db, ex));
    return { plans, exercises: new Map(exercises.map((e) => [e.id, e])), targets };
  });
  if (!data) return null;
  if (data.plans.length === 0) return <p className="muted">Brak planów. Zaimportuj plan na ekranie Trening.</p>;

  const ordered = [...queueCycle(data.plans), ...data.plans.filter((p) => p.weekday === null)];
  return (
    <>
      {ordered.map((p) => (
        <div className="card" key={p.id}>
          <h2>
            {p.name}{' '}
            <span className="muted small">{p.weekday === null ? 'bez dnia' : WEEKDAY_NAMES[p.weekday]}</span>
          </h2>
          <ul className="list">
            {p.items.map((item, i) => {
              const ex = data.exercises.get(item.exerciseId);
              if (!ex) return null;
              return (
                <li key={i}>
                  <span>
                    {ex.name}
                    <br />
                    <span className="muted small">
                      {item.sets} × {ex.lower}–{ex.upper}
                      {ex.type === 'time' ? ' s' : ''} · {TYPE_LABEL[ex.type]}
                      {ex.unilateral ? ' · jednostronne' : ''} · przerwa {item.restSec} s
                    </span>
                  </span>
                  <span className="small" style={{ whiteSpace: 'nowrap' }}>
                    {formatTarget(ex, data.targets.get(ex.id)!)}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </>
  );
}
