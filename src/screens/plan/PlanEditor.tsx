import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../../db/db';
import { deletePlan, movePlanItem, removePlanItem, renamePlan, setPlanWeekday, updatePlanItem } from '../../db/plans';
import { proposeTarget } from '../../db/repo';
import type { Target } from '../../db/types';
import { formatNumber } from '../../domain/numbers';
import { formatResult } from '../../format';
import { BackLink, ConfirmButton, formatRest, MiniStepper, WeekdaySelect } from '../../ui';

/** Edit one plan: name, day, exercises (order, sets, rest). Changes save immediately. */
export function PlanEditor({
  planId,
  onBack,
  onAddExercise,
  onOpenExercise,
}: {
  planId: string;
  onBack: () => void;
  onAddExercise: () => void;
  onOpenExercise: (id: string) => void;
}) {
  const data = useLiveQuery(async () => {
    const plan = await db.plans.get(planId);
    if (!plan) return null;
    const exercises = new Map((await db.exercises.toArray()).map((e) => [e.id, e]));
    const targets = new Map<string, Target>();
    for (const it of plan.items) {
      const ex = exercises.get(it.exerciseId);
      if (ex) targets.set(ex.id, await proposeTarget(db, ex));
    }
    const active = await db.sessions.where('status').equals('active').first();
    return { plan, exercises, targets, locked: active?.planId === planId };
  }, [planId]);
  const [error, setError] = useState<string | null>(null);

  if (data === undefined) return null;
  if (data === null) return <BackLink onClick={onBack} label="Plany" />;
  const { plan, exercises, targets, locked } = data;

  const run = async (fn: () => Promise<void>) => {
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się');
    }
  };

  return (
    <>
      <BackLink onClick={onBack} label="Plany" />
      <div className="card form">
        <PlanNameField key={plan.id} planId={plan.id} initial={plan.name} />
        <WeekdaySelect value={plan.weekday} onChange={(d) => run(() => setPlanWeekday(db, plan.id, d))} />
      </div>

      {locked && (
        <p className="notice">Ten plan jest w trakcie treningu — kolejności nie można teraz zmieniać.</p>
      )}
      {error && <p className="error">{error}</p>}

      <div className="card">
        <h2>Ćwiczenia</h2>
        {plan.items.length === 0 && <p className="muted">Plan jest pusty.</p>}
        <ol className="plan-items">
          {plan.items.map((it, i) => {
            const ex = exercises.get(it.exerciseId);
            if (!ex) return null;
            const t = targets.get(ex.id);
            return (
              <li key={it.exerciseId}>
                <div className="item-head">
                  <button className="link item-name" onClick={() => onOpenExercise(ex.id)}>
                    {i + 1}. {ex.name}
                  </button>
                  <div className="order">
                    <button
                      className="icon-btn small"
                      aria-label={`${ex.name}: w górę`}
                      disabled={locked || i === 0}
                      onClick={() => run(() => movePlanItem(db, plan.id, i, i - 1))}
                    >
                      ↑
                    </button>
                    <button
                      className="icon-btn small"
                      aria-label={`${ex.name}: w dół`}
                      disabled={locked || i === plan.items.length - 1}
                      onClick={() => run(() => movePlanItem(db, plan.id, i, i + 1))}
                    >
                      ↓
                    </button>
                  </div>
                </div>
                <p className="muted small">
                  {ex.lower}–{ex.upper}
                  {ex.type === 'time' ? ' s' : ' powt.'} · skok {formatNumber(ex.increment)} kg
                  {t ? <> · następny cel {formatResult(ex.type, t)}</> : null}
                </p>
                <div className="item-controls">
                  <label>
                    <span className="small">Serie</span>
                    <MiniStepper
                      label={`${ex.name}: serie`}
                      value={it.sets}
                      step={1}
                      min={1}
                      max={20}
                      onChange={(n) => run(() => updatePlanItem(db, plan.id, i, { sets: n }))}
                    />
                  </label>
                  <label>
                    <span className="small">Przerwa</span>
                    <MiniStepper
                      label={`${ex.name}: przerwa`}
                      value={it.restSec}
                      step={15}
                      min={0}
                      max={900}
                      format={formatRest}
                      onChange={(n) => run(() => updatePlanItem(db, plan.id, i, { restSec: n }))}
                    />
                  </label>
                  <button className="link danger" onClick={() => run(() => removePlanItem(db, plan.id, i))}>
                    Usuń
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
        <button className="btn" onClick={onAddExercise}>
          + Dodaj ćwiczenie
        </button>
      </div>

      {!locked && (
        <div className="card">
          <ConfirmButton
            label="Usuń plan"
            confirmLabel="Usuń plan"
            question={<>Usunąć plan {plan.name}? Ćwiczenia i historia treningów zostaną.</>}
            onConfirm={async () => {
              await deletePlan(db, plan.id);
              onBack();
            }}
          />
        </div>
      )}
    </>
  );
}

/** Plan name, saved when the field loses focus (or on Enter). Starts with the stored name. */
function PlanNameField({ planId, initial }: { planId: string; initial: string }) {
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (name.trim() === initial) return;
    try {
      await renamePlan(db, planId, name);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Błąd');
    }
  }

  return (
    <label className="field">
      <span>Nazwa planu</span>
      <input
        className="input"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
      {error && <span className="error small">{error}</span>}
    </label>
  );
}
