import { useState } from 'react';
import { flushSync } from 'react-dom';
import {
  dateKey,
  PLAN_ORDERS,
  sortPlans,
  useWeekPlans,
  type Plan,
  type PlanOrder,
  type Weekday,
} from '../../../core';
import { PlusIcon } from '../../components';
import { daysNote, timeNote } from '../../format';
import { useNow } from '../../hooks';
import { saveOrder, storedOrder } from '../../planOrder';
import { SwipeCards } from '../../SwipeCards';
import { usePlanImport } from '../ImportPlan';
import { PlanCreator, type NewPlanStart } from './CreatePlan';
import { DayPage } from './DayPage';
import { PlanEditor } from './PlanEditor';
import { PlanSort } from './PlanSort';
import { AddPlan, dayTitle } from './PlanWindows';
import { T } from '../../texts';

type View =
  | { kind: 'plans' }
  | { kind: 'day'; day: Weekday }
  /** day = the page of a day it was opened from. */
  | { kind: 'plan'; id: string; day?: Weekday };

/** Plan tab: the week, a day, a plan (spec §4 Plan). The exercise library is in Ustawienia. */
export function PlanTab() {
  const [view, setView] = useState<View>({ kind: 'plans' });
  const [creating, setCreating] = useState<NewPlanStart | null>(null);
  // The card of all plans in view, the same after coming back from a plan.
  const [card, setCard] = useState(0);

  if (view.kind === 'plan') {
    return (
      <PlanEditor
        key={view.id}
        planId={view.id}
        backLabel={view.day === undefined ? T.plan.title : dayTitle(view.day)}
        onBack={() => setView(view.day === undefined ? { kind: 'plans' } : { kind: 'day', day: view.day })}
      />
    );
  }
  return (
    <PlanCreator creating={creating} onClose={() => setCreating(null)}>
      {view.kind === 'day' ? (
        <DayPage
          key={view.day}
          day={view.day}
          onBack={() => setView({ kind: 'plans' })}
          onOpenPlan={(id) => setView({ kind: 'plan', id, day: view.day })}
          onNewPlan={() => setCreating({ day: view.day })}
        />
      ) : (
        <PlanList
          card={card}
          onCard={setCard}
          onOpen={(id) => setView({ kind: 'plan', id })}
          onOpenDay={(day) => setView({ kind: 'day', day })}
          onNew={() => setCreating({})}
        />
      )}
    </PlanCreator>
  );
}

/** The week, Monday to Sunday, with the plan of each day; under it every plan there is. */
function PlanList({
  card,
  onCard,
  onOpen,
  onOpenDay,
  onNew,
}: {
  card: number;
  onCard: (card: number) => void;
  onOpen: (id: string) => void;
  onOpenDay: (day: Weekday) => void;
  onNew: () => void;
}) {
  const [open, setOpen] = useState(false);
  const file = usePlanImport();
  const [chosen, setChosen] = useState(() => storedOrder('plan-order', 'days'));
  const data = useWeekPlans(dateKey(new Date(useNow(30_000))));
  if (!data) return null;
  const plans = data.plans.map((x) => x.plan);
  // One or two plans need no order of their own.
  const canSort = plans.length > 2;
  const order = canSort ? chosen : 'days';
  const close = () => setOpen(false);

  function choose(next: PlanOrder) {
    setChosen(next);
    onCard(0); // the order starts there
    saveOrder('plan-order', next);
  }

  function fromFile() {
    // The window goes first: under an open one the file input is inactive.
    flushSync(close);
    file.choose();
  }

  return (
    <div className="plans" data-fit>
      <div role="status">
        {file.done && <p className="muted page-message">{T.importing.done}</p>}
        {file.error && <p className="page-message error">{file.error}</p>}
      </div>

      <h2 className="list-title">{T.plan.yourWeek}</h2>
      <ul className="plan-week">
        {data.days.map(({ weekday: day, plans }) => (
          <DayRow key={day} day={day} plans={plans} today={day === data.today.weekday ? data.today : null} onClick={() => onOpenDay(day)} />
        ))}
      </ul>

      <div className="today-head all-head">
        <h2>{T.plan.all}</h2>
        {canSort && <PlanSort label={T.plan.order} value={order} onChange={choose} orders={PLAN_ORDERS} />}
        {plans.length > 0 && (
          <button className="icon-btn" aria-label={T.plan.add} onClick={() => setOpen(true)}>
            <span>
              <PlusIcon />
            </span>
          </button>
        )}
      </div>
      {plans.length === 0 ? (
        <button className="add-flat" onClick={() => setOpen(true)}>
          {T.plan.add}
          <span className="row-plus">
            <PlusIcon />
          </span>
        </button>
      ) : (
        <SwipeCards
          key={order}
          className="list surface-list all-plans"
          items={sortPlans(data.plans, order)}
          least={2}
          card={card}
          onCard={onCard}
          row={({ plan, time }) => (
            <li key={plan.id} className="tap-row">
              <button onClick={() => onOpen(plan.id)}>
                <span className="activity-name">{plan.name}</span>
                <span className="activity-time">{order.startsWith('time') ? timeNote(time) : daysNote(plan.weekdays)}</span>
                <Arrow />
              </button>
            </li>
          )}
        />
      )}

      {open && (
        <AddPlan
          onNew={() => {
            close();
            onNew();
          }}
          onFile={fromFile}
          onClose={close}
        />
      )}
      {file.ui}
    </div>
  );
}

/**
 * With a plan a raised tile, without one a quiet row; both open the page of the day.
 * Today has a dot: orange, and green after a workout.
 */
function DayRow({ day, plans, today, onClick }: { day: Weekday; plans: Plan[]; today: { done: boolean } | null; onClick: () => void }) {
  const free = plans.length === 0;
  const name = dayTitle(day);
  const label = today?.done ? T.plan.dayTodayDone(name) : today ? T.plan.dayToday(name) : name;
  return (
    <li className={`${free ? 'free' : 'has'} ${today ? 'now' : ''} ${today?.done ? 'done' : ''}`}>
      <button aria-label={T.plan.dayPlans(label, free ? T.plan.noPlan : plans.map((p) => p.name).join(', '))} onClick={onClick}>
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
