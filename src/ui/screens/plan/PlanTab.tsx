import { useState } from 'react';
import { createPlan, useExercise, usePlanList } from '../../../core';
import { formatWeekdays } from '../../format';
import { ExerciseForm } from '../exercises/ExerciseForm';
import { ExercisePicker } from './ExercisePicker';
import { PlanEditor } from './PlanEditor';

type View =
  | { kind: 'plans' }
  | { kind: 'plan'; id: string }
  | { kind: 'pick'; planId: string }
  /** back = where Cancel goes; done = where saving goes (defaults to back). */
  | { kind: 'exercise'; id?: string; planId?: string; back: View; done?: View };

/** Plan tab: the plans (spec §4 Plan). The exercise library is in Ustawienia. */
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
        <ExercisePicker
          planId={view.planId}
          onBack={() => setView({ kind: 'plan', id: view.planId })}
          onNew={() => setView({ kind: 'exercise', planId: view.planId, back: view, done: { kind: 'plan', id: view.planId } })}
        />
      );
    case 'exercise':
      return <ExerciseView view={view} setView={setView} />;
    default:
      return <PlanList onOpen={(id) => setView({ kind: 'plan', id })} />;
  }
}

function ExerciseView({ view, setView }: { view: Extract<View, { kind: 'exercise' }>; setView: (v: View) => void }) {
  const exercise = useExercise(view.id);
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
  const data = usePlanList();
  if (!data) return null;
  const { ordered, nextPlanId, clashDays: clash } = data;

  async function add() {
    try {
      const p = await createPlan(name);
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
            {p.id === nextPlanId && <span className="tag">następny</span>}
            <br />
            <span className="muted small">
              {formatWeekdays(p.weekdays)}
              {p.weekdays.some((d) => clash.has(d)) ? ' · ten sam dzień co inny plan' : ''} · {p.items.length}{' '}
              {p.items.length === 1 ? 'ćwiczenie' : p.items.length >= 2 && p.items.length <= 4 ? 'ćwiczenia' : 'ćwiczeń'}
            </span>
          </span>
          <span className="chevron" aria-hidden="true">
            ›
          </span>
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
