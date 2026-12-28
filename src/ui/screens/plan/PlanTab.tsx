import { useState } from 'react';
import { flushSync } from 'react-dom';
import {
  dateKey,
  sortPlans,
  useExercise,
  useWeekPlans,
  type Plan,
  type PlanOrder,
  type PlanTime,
  type Weekday,
} from '../../../core';
import { PlusIcon, SortIcon } from '../../components';
import { formatWeekdays } from '../../format';
import { useNow } from '../../hooks';
import { savePlanOrder, storedPlanOrder } from '../../planOrder';
import { ExerciseForm } from '../exercises/ExerciseForm';
import { usePlanImport } from '../ImportPlan';
import { DayPage, plansOn } from './DayPage';
import { ExercisePicker } from './ExercisePicker';
import { PlanEditor } from './PlanEditor';
import { AddPlan, dayTitle, NewPlan } from './PlanWindows';

type View =
  | { kind: 'plans' }
  | { kind: 'day'; day: Weekday }
  /** day = the page of a day it was opened from. */
  | { kind: 'plan'; id: string; day?: Weekday }
  | { kind: 'pick'; plan: Extract<View, { kind: 'plan' }> }
  /** back = where Cancel goes; done = where saving goes (defaults to back). */
  | { kind: 'exercise'; id?: string; planId?: string; back: View; done?: View };

/** Plan tab: the week, a day, a plan (spec §4 Plan). The exercise library is in Ustawienia. */
export function PlanTab({ openPlan }: { /** Starts on the page of this plan. */ openPlan: string | null }) {
  const [view, setView] = useState<View>(openPlan === null ? { kind: 'plans' } : { kind: 'plan', id: openPlan });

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
          key={view.id}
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

/** The week, Monday to Sunday, with the plan of each day; under it every plan there is. */
function PlanList({ onOpen, onOpenDay }: { onOpen: (id: string) => void; onOpenDay: (day: Weekday) => void }) {
  const [open, setOpen] = useState<'add' | 'new' | null>(null);
  const file = usePlanImport();
  const [chosen, setChosen] = useState(storedPlanOrder);
  const data = useWeekPlans(dateKey(new Date(useNow(30_000))));
  if (!data) return null;
  const plans = data.plans.map((x) => x.plan);
  // One or two plans need no order of their own.
  const canSort = plans.length > 2;
  const order = canSort ? chosen : 'days';
  const close = () => setOpen(null);

  function choose(next: PlanOrder) {
    setChosen(next);
    savePlanOrder(next);
  }

  function fromFile() {
    // The window goes first: under an open one the file input is inactive.
    flushSync(close);
    file.choose();
  }

  return (
    <div className="plans">
      <div role="status">
        {file.done && <p className="muted page-message">Zaimportowano.</p>}
        {file.error && <p className="page-message error">{file.error}</p>}
      </div>

      <h2 className="list-title">Twój tydzień</h2>
      <ul className="plan-week">
        {WEEK.map((day) => (
          <DayRow key={day} day={day} plans={plansOn(plans, day)} today={day === data.today.weekday ? data.today : null} onClick={() => onOpenDay(day)} />
        ))}
      </ul>

      <div className="today-head all-head">
        <h2>Wszystkie plany</h2>
        {canSort && (
          // The phone's own list opens over the icon.
          <span className="icon-btn sort type-filter">
            <SortIcon />
            <select aria-label="Kolejność planów" value={order} onChange={(e) => choose(e.target.value as PlanOrder)}>
              <option value="days">Dni: od poniedziałku</option>
              <option value="days-desc">Dni: od niedzieli</option>
              <hr />
              <option value="time">Czas: od najkrótszego</option>
              <option value="time-desc">Czas: od najdłuższego</option>
              <hr />
              <option value="name">Nazwa: od A do Z</option>
              <option value="name-desc">Nazwa: od Z do A</option>
            </select>
          </span>
        )}
        {plans.length > 0 && (
          <button className="icon-btn" aria-label="Dodaj plan" onClick={() => setOpen('add')}>
            <span>
              <PlusIcon />
            </span>
          </button>
        )}
      </div>
      {plans.length === 0 ? (
        <button className="add-flat" onClick={() => setOpen('add')}>
          Dodaj plan
          <span className="row-plus">
            <PlusIcon />
          </span>
        </button>
      ) : (
        <ul className="list surface-list all-plans">
          {sortPlans(data.plans, order).map(({ plan, time }) => (
            <li key={plan.id} className="tap-row">
              <button onClick={() => onOpen(plan.id)}>
                <span className="activity-name">{plan.name}</span>
                <span className="activity-time">{order.startsWith('time') ? timeNote(time) : daysNote(plan)}</span>
                <Arrow />
              </button>
            </li>
          ))}
        </ul>
      )}

      {open === 'add' && <AddPlan onNew={() => setOpen('new')} onFile={fromFile} onClose={close} />}
      {open === 'new' && <NewPlan onCreated={onOpen} onClose={close} />}
      {file.ui}
    </div>
  );
}

const daysNote = (plan: Plan) => (plan.weekdays.length > 0 ? formatWeekdays(plan.weekdays) : 'bez\u00a0dnia');
/** Without a finished workout there is no real time, only the default hour. */
const timeNote = (time: PlanTime) => (time.workouts > 0 ? `ok.\u00a0${time.minutes}\u00a0min` : 'brak\u00a0czasu');

const WEEK: Weekday[] = [0, 1, 2, 3, 4, 5, 6];

/**
 * With a plan a raised tile, without one a quiet row; both open the page of the day.
 * Today has a dot: orange, and green after a workout.
 */
function DayRow({ day, plans, today, onClick }: { day: Weekday; plans: Plan[]; today: { done: boolean } | null; onClick: () => void }) {
  const free = plans.length === 0;
  const name = dayTitle(day);
  const label = `${name}${today ? ', dziś' : ''}${today?.done ? ', trening zrobiony' : ''}`;
  return (
    <li className={`${free ? 'free' : 'has'} ${today ? 'now' : ''} ${today?.done ? 'done' : ''}`}>
      <button aria-label={`${label}: ${free ? 'bez planu' : plans.map((p) => p.name).join(', ')}`} onClick={onClick}>
        <span>{name}</span>
        <span className="day-plan">
          {plans.map((p, i) => (
            <span key={p.id}>
              {p.name}
              {i < plans.length - 1 && ' +'}
            </span>
          ))}
        </span>
        <Arrow />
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
