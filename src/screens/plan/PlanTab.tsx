import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../../db/db';
import { createPlan } from '../../db/plans';
import { WEEKDAY_NAMES } from '../../domain/dates';
import { nextQueuedPlan, queueCycle } from '../../domain/queue';
import { ExerciseForm } from './ExerciseForm';
import { ExerciseLibrary } from './ExerciseLibrary';
import { PlanEditor } from './PlanEditor';

type View =
  | { kind: 'plans' }
  | { kind: 'library' }
  | { kind: 'plan'; id: string }
  | { kind: 'pick'; planId: string }
  /** back = where Cancel goes; done = where saving goes (defaults to back). */
  | { kind: 'exercise'; id?: string; planId?: string; back: View; done?: View };

/** Plan tab: plans and the exercise library (spec §4 Plan). */
export function PlanTab() {
  const [view, setView] = useState<View>({ kind: 'plans' });

  switch (view.kind) {
    case 'plan':
      return (
        <PlanEditor
          planId={view.id}
          onBack={() => setView({ kind: 'plans' })}
          onAddExercise={() => setView({ kind: 'pick', planId: view.id })}
          onOpenExercise={(id) => setView({ kind: 'exercise', id, back: view })}
        />
      );
    case 'pick':
      return (
        <ExerciseLibrary
          pickForPlanId={view.planId}
          onBack={() => setView({ kind: 'plan', id: view.planId })}
          onOpen={(id) => setView({ kind: 'exercise', id, back: view })}
          onNew={() => setView({ kind: 'exercise', planId: view.planId, back: view, done: { kind: 'plan', id: view.planId } })}
        />
      );
    case 'exercise':
      return <ExerciseView view={view} setView={setView} />;
    default:
      return (
        <>
          <div className="segmented" role="tablist">
            <button role="tab" aria-selected={view.kind === 'plans'} onClick={() => setView({ kind: 'plans' })}>
              Plany
            </button>
            <button role="tab" aria-selected={view.kind === 'library'} onClick={() => setView({ kind: 'library' })}>
              Ćwiczenia
            </button>
          </div>
          {view.kind === 'plans' ? (
            <PlanList onOpen={(id) => setView({ kind: 'plan', id })} />
          ) : (
            <ExerciseLibrary
              onOpen={(id) => setView({ kind: 'exercise', id, back: view })}
              onNew={() => setView({ kind: 'exercise', back: view })}
            />
          )}
        </>
      );
  }
}

function ExerciseView({ view, setView }: { view: Extract<View, { kind: 'exercise' }>; setView: (v: View) => void }) {
  const exercise = useLiveQuery(async () => (view.id ? (await db.exercises.get(view.id)) ?? null : null), [view.id]);
  if (view.id && exercise === undefined) return null;
  return (
    <ExerciseForm
      key={view.id ?? 'new'}
      {...(exercise ? { exercise } : {})}
      {...(view.planId ? { presetPlanId: view.planId } : {})}
      onDone={() => setView(view.done ?? view.back)}
      onCancel={() => setView(view.back)}
    />
  );
}

function PlanList({ onOpen }: { onOpen: (id: string) => void }) {
  const [name, setName] = useState('');
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const data = useLiveQuery(async () => ({
    plans: await db.plans.toArray(),
    sessions: await db.sessions.toArray(),
  }));
  if (!data) return null;
  const ordered = [...queueCycle(data.plans), ...data.plans.filter((p) => p.weekday === null)];
  const next = nextQueuedPlan(data.plans, data.sessions);
  const days = data.plans.filter((p) => p.weekday !== null).map((p) => p.weekday);
  const clash = new Set(days.filter((d, i) => days.indexOf(d) !== i));

  async function add() {
    try {
      const p = await createPlan(db, name);
      setName('');
      setAdding(false);
      setError(null);
      onOpen(p.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Błąd');
    }
  }

  return (
    <>
      {data.plans.length === 0 && (
        <p className="muted">Brak planów. Dodaj plan albo zaimportuj go z pliku .md (Ustawienia).</p>
      )}
      {ordered.map((p) => (
        <button key={p.id} className="card plan-card" onClick={() => onOpen(p.id)}>
          <span>
            <strong>{p.name}</strong>
            {p.id === next?.id && <span className="tag">następny</span>}
            <br />
            <span className="muted small">
              {p.weekday === null ? 'bez dnia' : WEEKDAY_NAMES[p.weekday]}
              {p.weekday !== null && clash.has(p.weekday) ? ' · ten sam dzień co inny plan' : ''} · {p.items.length}{' '}
              {p.items.length === 1 ? 'ćwiczenie' : p.items.length >= 2 && p.items.length <= 4 ? 'ćwiczenia' : 'ćwiczeń'}
            </span>
          </span>
          <span aria-hidden="true">›</span>
        </button>
      ))}
      {adding ? (
        <div className="card form">
          <label className="field">
            <span>Nazwa nowego planu</span>
            <input className="input" value={name} autoFocus onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
          </label>
          {error && <p className="error small">{error}</p>}
          <div className="row">
            <button className="btn" onClick={add}>Utwórz</button>
            <button className="btn secondary" onClick={() => { setAdding(false); setError(null); }}>Anuluj</button>
          </div>
        </div>
      ) : (
        <button className="btn" onClick={() => setAdding(true)}>+ Nowy plan</button>
      )}
    </>
  );
}
