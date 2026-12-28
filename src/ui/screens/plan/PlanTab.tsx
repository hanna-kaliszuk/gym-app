import { useState } from 'react';
import { flushSync } from 'react-dom';
import { useExercise, usePlanList, type Plan, type Weekday } from '../../../core';
import { PlusIcon } from '../../components';
import { TopAction } from '../../TopAction';
import { ExerciseForm } from '../exercises/ExerciseForm';
import { usePlanImport } from '../ImportPlan';
import { DayPage, plansOn } from './DayPage';
import { ExercisePicker } from './ExercisePicker';
import { PlanEditor } from './PlanEditor';
import { AddPlan, dayTitle, NewPlan, PickPlan } from './PlanWindows';

type View =
  | { kind: 'plans' }
  | { kind: 'day'; day: Weekday }
  /** day = the page of a day it was opened from. */
  | { kind: 'plan'; id: string; day?: Weekday }
  | { kind: 'pick'; plan: Extract<View, { kind: 'plan' }> }
  /** back = where Cancel goes; done = where saving goes (defaults to back). */
  | { kind: 'exercise'; id?: string; planId?: string; back: View; done?: View };

/** Plan tab: the week, a day, a plan (spec §4 Plan). The exercise library is in Ustawienia. */
export function PlanTab() {
  const [view, setView] = useState<View>({ kind: 'plans' });

  switch (view.kind) {
    case 'day':
      return (
        <DayPage
          key={view.day}
          day={view.day}
          onBack={() => setView({ kind: 'plans' })}
          onOpenPlan={(id) => setView({ kind: 'plan', id, day: view.day })}
        />
      );
    case 'plan':
      return (
        <PlanEditor
          planId={view.id}
          backLabel={view.day === undefined ? 'Plany' : dayTitle(view.day)}
          onBack={() => setView(view.day === undefined ? { kind: 'plans' } : { kind: 'day', day: view.day })}
          onAddExercise={() => setView({ kind: 'pick', plan: view })}
          onOpenExercise={(id) => setView({ kind: 'exercise', id, back: view })}
        />
      );
    case 'pick':
      return (
        <ExercisePicker
          planId={view.plan.id}
          onBack={() => setView(view.plan)}
          onNew={() => setView({ kind: 'exercise', planId: view.plan.id, back: view, done: view.plan })}
        />
      );
    case 'exercise':
      return <ExerciseView view={view} setView={setView} />;
    default:
      return <PlanList onOpen={(id) => setView({ kind: 'plan', id })} onOpenDay={(day) => setView({ kind: 'day', day })} />;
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

/** The week, Monday to Sunday, with the plan of each day; under it the plans without a day. */
function PlanList({ onOpen, onOpenDay }: { onOpen: (id: string) => void; onOpenDay: (day: Weekday) => void }) {
  const [open, setOpen] = useState<OpenWindow | null>(null);
  const file = usePlanImport();
  const data = usePlanList();
  if (!data) return null;
  const extra = data.plans.filter((p) => p.weekdays.length === 0).sort((a, b) => a.name.localeCompare(b.name, 'pl', { numeric: true }));
  const ordered = [...data.ordered.filter((p) => p.weekdays.length > 0), ...extra];
  const close = () => setOpen(null);

  function fromFile() {
    // The window goes first: under an open one the file input is inactive.
    flushSync(close);
    file.choose();
  }

  return (
    <div className="plans">
      <TopAction>
        <button className="icon-btn add" aria-label="Dodaj plan" onClick={() => setOpen({ kind: 'add' })}>
          <span>
            <PlusIcon />
          </span>
        </button>
      </TopAction>
      <div role="status">
        {file.done && <p className="muted page-message">Zaimportowano.</p>}
        {file.error && <p className="page-message error">{file.error}</p>}
      </div>

      <h2 className="list-title">Twój tydzień</h2>
      <ul className="plan-week">
        {WEEK.map((day) => {
          const plans = plansOn(ordered, day);
          return <DayRow key={day} day={day} plans={plans} onClick={() => (plans.length > 0 ? onOpenDay(day) : setOpen({ kind: 'day', day }))} />;
        })}
      </ul>

      {extra.length > 0 && (
        <>
          <h2 className="list-title">Dodatkowe plany</h2>
          <ul className="plan-week extra">
            {extra.map((p) => (
              <li key={p.id} className="has">
                <button onClick={() => onOpen(p.id)}>
                  <span className="extra-name">{p.name}</span>
                  <Arrow />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {open?.kind === 'add' && <AddPlan onNew={() => setOpen({ kind: 'new' })} onFile={fromFile} onClose={close} />}
      {open?.kind === 'new' && <NewPlan {...(open.day === undefined ? {} : { day: open.day })} onCreated={onOpen} onClose={close} />}
      {open?.kind === 'day' && (
        <PickPlan day={open.day} plans={ordered} onNew={() => setOpen({ kind: 'new', day: open.day })} onFile={fromFile} onClose={close} />
      )}
      {file.ui}
    </div>
  );
}

type OpenWindow = { kind: 'add' } | { kind: 'new'; day?: Weekday } | { kind: 'day'; day: Weekday };

const WEEK: Weekday[] = [0, 1, 2, 3, 4, 5, 6];

/** With a plan a raised tile that opens the day; without one a quiet row with a plus. */
function DayRow({ day, plans, onClick }: { day: Weekday; plans: Plan[]; onClick: () => void }) {
  const free = plans.length === 0;
  const name = dayTitle(day);
  return (
    <li className={free ? 'free' : 'has'}>
      <button aria-label={`${name}: ${free ? 'dodaj plan' : plans.map((p) => p.name).join(', ')}`} onClick={onClick}>
        <span>{name}</span>
        <span className="day-plan">
          {plans.map((p, i) => (
            <span key={p.id}>
              {p.name}
              {i < plans.length - 1 && ' +'}
            </span>
          ))}
        </span>
        {free ? (
          <span className="row-plus">
            <PlusIcon />
          </span>
        ) : (
          <Arrow />
        )}
      </button>
    </li>
  );
}

function Arrow() {
  return (
    <span className="chevron" aria-hidden="true">
      ›
    </span>
  );
}
