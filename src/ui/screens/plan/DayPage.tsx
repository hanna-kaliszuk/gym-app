import { useLayoutEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  addActivityToDay,
  errorText,
  removeActivityFromDay,
  removePlanFromDay,
  useDayPlans,
  type Activity,
  type Plan,
  type Weekday,
} from '../../../core';
import { BackLink, Dialog, PlusIcon } from '../../components';
import { formatWeekdays, planFacts, planTitle } from '../../format';
import { SwipeRow, useLeavingRow } from '../../SwipeRow';
import { useTitle } from '../../title';
import { ActivityForm } from '../ActivityWindows';
import { usePlanImport } from '../ImportPlan';
import { FROM_DAY, otherDays, RemoveActivity, RemoveFromDay } from '../RemoveFromDay';
import { AddRow, dayTitle, PickPlan, WindowHead } from './PlanWindows';
import { T } from '../../texts';

type OpenWindow =
  | { kind: 'plan' | 'activity' | 'new-activity' }
  | { kind: 'edit'; activity: Activity }
  | { kind: 'remove-plan'; plan: Plan }
  | { kind: 'remove-activity'; activity: Activity };

const FAILED = T.common.notDeleted;

/** One day of the week: its plans and activities. Adding and deleting here concerns only this day. */
export function DayPage({
  day,
  onBack,
  onOpenPlan,
  onNewPlan,
}: {
  day: Weekday;
  onBack: () => void;
  onOpenPlan: (id: string) => void;
  onNewPlan: () => void;
}) {
  const [open, setOpen] = useState<OpenWindow | null>(null);
  const { leaving, leave, error } = useLeavingRow();
  const file = usePlanImport();
  const data = useDayPlans(day);
  useTitle(dayTitle(day));
  useLayoutEffect(() => window.scrollTo(0, 0), []);
  if (!data) return null;

  const { plans, activities: here, otherActivities: elsewhere } = data;
  const close = () => setOpen(null);
  const removeActivity = ({ id }: Activity) => {
    close();
    leave(id, () => removeActivityFromDay(id, day), FAILED);
  };
  const addPlan = () => setOpen({ kind: 'plan' });
  // Without any other activity there is nothing to choose from.
  const addActivity = () => setOpen({ kind: elsewhere.length > 0 ? 'activity' : 'new-activity' });

  function fromFile() {
    // The window goes first: under an open one the file input is inactive.
    flushSync(close);
    file.choose();
  }

  return (
    <>
      <BackLink onClick={onBack} label={T.plan.week} />
      <div role="status">
        {file.done && <p className="muted page-message">{T.importing.done}</p>}
        {file.error && <p className="page-message error">{file.error}</p>}
      </div>
      <div className="day-page">
        <section>
          <SectionHead title={plans.length > 1 ? T.day.workouts : T.day.workout} add={T.plan.add} empty={plans.length === 0} onAdd={addPlan} />
          {plans.length > 0 && (
            <ul className="list day-plans">
              {plans.map(({ plan: p, time }) => (
                <SwipeRow key={p.id} leaving={p.id === leaving} onDelete={() => setOpen({ kind: 'remove-plan', plan: p })}>
                  <button className="start-card" onClick={() => onOpenPlan(p.id)}>
                    <span className="start-text">
                      <strong>{planTitle(p.name)}</strong>
                      <span className="muted">{planFacts(p, time.minutes)}</span>
                    </span>
                    <Arrow />
                  </button>
                </SwipeRow>
              ))}
            </ul>
          )}
        </section>
        <section>
          <SectionHead title={T.day.activities} add={T.day.addActivity} empty={here.length === 0} onAdd={addActivity} />
          {here.length > 0 && (
            <ul className="list surface-list">
              {here.map((a) => (
                <SwipeRow key={a.id} leaving={a.id === leaving} onDelete={() => setOpen({ kind: 'remove-activity', activity: a })}>
                  <button onClick={() => setOpen({ kind: 'edit', activity: a })}>
                    <span className="activity-name">{a.name}</span>
                    {a.durationMin ? <span className="activity-time"> {T.units.inMinutes(a.durationMin)}</span> : null}
                    <Arrow />
                  </button>
                </SwipeRow>
              ))}
            </ul>
          )}
        </section>
        {error}
      </div>

      {open?.kind === 'plan' && (
        <PickPlan
          day={day}
          plans={data.otherPlans}
          onNew={() => {
            close();
            onNewPlan();
          }}
          onFile={fromFile}
          onClose={close}
        />
      )}
      {open?.kind === 'activity' && (
        <PickActivity day={day} activities={elsewhere} onNew={() => setOpen({ kind: 'new-activity' })} onClose={close} />
      )}
      {open?.kind === 'new-activity' && <ActivityForm day={day} onClose={close} />}
      {open?.kind === 'edit' && (
        <ActivityForm activity={open.activity} day={day} onDelete={() => removeActivity(open.activity)} onClose={close} />
      )}
      {open?.kind === 'remove-plan' && (
        <RemoveFromDay
          title={T.plan.askRemoveFrom(T.plan.namedInside(open.plan.name), FROM_DAY[day])}
          onRemove={() => {
            close();
            leave(open.plan.id, () => removePlanFromDay(open.plan.id, day), FAILED);
          }}
          onClose={close}
        >
          {planLeft(open.plan, day)}
        </RemoveFromDay>
      )}
      {open?.kind === 'remove-activity' && (
        <RemoveActivity activity={open.activity} day={day} onRemove={() => removeActivity(open.activity)} onClose={close} />
      )}
      {file.ui}
    </>
  );
}

/** With something in the section a round plus at its heading; an empty one is a row that adds the first thing. */
function SectionHead({ title, add, empty, onAdd }: { title: string; add: string; empty: boolean; onAdd: () => void }) {
  return (
    <>
      <div className="today-head">
        <h2>{title}</h2>
        {!empty && (
          <button className="icon-btn" aria-label={add} onClick={onAdd}>
            <span>
              <PlusIcon />
            </span>
          </button>
        )}
      </div>
      {empty && (
        <button className="add-flat" onClick={onAdd}>
          {add}
          <span className="row-plus">
            <PlusIcon />
          </span>
        </button>
      )}
    </>
  );
}

function Arrow() {
  return (
    <span className="chevron" aria-hidden="true">
      ›
    </span>
  );
}

/** What stays when the plan is taken off this day. */
function planLeft(plan: Plan, day: Weekday): string {
  const others = otherDays(plan.weekdays, day);
  return others === ''
    ? T.plan.onlyDay(FROM_DAY[day])
    : T.plan.otherDaysStay(FROM_DAY[day], others.replace(/^./, (c) => c.toUpperCase()));
}

/** One of the activities also on this day (it keeps its other days), or a new one. */
function PickActivity({
  day,
  activities,
  onNew,
  onClose,
}: {
  day: Weekday;
  activities: Activity[];
  onNew: () => void;
  onClose: () => void;
}) {
  const [error, setError] = useState<string | null>(null);

  async function pick({ id }: Activity) {
    try {
      await addActivityToDay(id, day);
      onClose();
    } catch (e) {
      setError(errorText(e, T.common.notSaved));
    }
  }

  return (
    <Dialog label={T.day.addActivity} className="window" onClose={onClose}>
      <WindowHead title={T.day.addActivity} onClose={onClose} />
      <ul className="list surface-list link-list">
        {activities.map((a) => (
          <AddRow key={a.id} name={a.name} note={formatWeekdays(a.weekdays)} onClick={() => void pick(a)} />
        ))}
        <AddRow name={T.activity.create} note="" onClick={onNew} />
      </ul>
      {error && (
        <p className="error small" role="alert">
          {error}
        </p>
      )}
    </Dialog>
  );
}
