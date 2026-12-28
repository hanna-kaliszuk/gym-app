import { useLayoutEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  addActivityToDay,
  removeActivityFromDay,
  removePlanFromDay,
  useActivities,
  usePlanTimes,
  WEEKDAY_NAMES,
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
import { AddRow, dayTitle, NewPlan, PickPlan, WindowHead } from './PlanWindows';

/** "ze środy": the day something is taken off. The two words stay in one line. */
const FROM_DAY = ['z\u00a0poniedziałku', 'z\u00a0wtorku', 'ze\u00a0środy', 'z\u00a0czwartku', 'z\u00a0piątku', 'z\u00a0soboty', 'z\u00a0niedzieli'] as const;

/** Plans of one day, in the order of the queue: the older one first. */
export const plansOn = (plans: Plan[], day: Weekday): Plan[] =>
  plans.filter((p) => p.weekdays.includes(day)).sort((a, b) => a.createdAt - b.createdAt || a.name.localeCompare(b.name));

type OpenWindow =
  | { kind: 'plan' | 'new-plan' | 'activity' | 'new-activity' }
  | { kind: 'edit'; activity: Activity }
  | { kind: 'remove-plan'; plan: Plan }
  | { kind: 'remove-activity'; activity: Activity };

const FAILED = 'Nie udało się usunąć. Spróbuj jeszcze raz.';

/** One day of the week: its plans and activities. Adding and deleting here concerns only this day. */
export function DayPage({ day, onBack, onOpenPlan }: { day: Weekday; onBack: () => void; onOpenPlan: (id: string) => void }) {
  const [open, setOpen] = useState<OpenWindow | null>(null);
  const { leaving, leave, error } = useLeavingRow();
  const file = usePlanImport();
  const times = usePlanTimes();
  const activities = useActivities();
  useTitle(dayTitle(day));
  useLayoutEffect(() => window.scrollTo(0, 0), []);
  if (!times || !activities) return null;

  const minutes = new Map(times.map(({ plan, time }) => [plan.id, time.minutes]));
  const all = times.map(({ plan }) => plan);
  const plans = plansOn(all, day);
  const here = activities.filter((a) => a.weekdays.includes(day)).sort((a, b) => a.name.localeCompare(b.name, 'pl'));
  const elsewhere = activities.filter((a) => !a.weekdays.includes(day));
  const close = () => setOpen(null);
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
      <BackLink onClick={onBack} label="Tydzień" />
      <div role="status">
        {file.done && <p className="muted page-message">Zaimportowano.</p>}
        {file.error && <p className="page-message error">{file.error}</p>}
      </div>
      <div className="day-page">
        <section>
          <SectionHead title={plans.length > 1 ? 'Treningi' : 'Trening'} add="Dodaj plan" empty={plans.length === 0} onAdd={addPlan} />
          {plans.length > 0 && (
            <ul className="list day-plans">
              {plans.map((p) => (
                <SwipeRow key={p.id} leaving={p.id === leaving} onSwipe={() => setOpen({ kind: 'remove-plan', plan: p })}>
                  <button className="start-card" onClick={() => onOpenPlan(p.id)}>
                    <span className="start-text">
                      <strong>{planTitle(p.name)}</strong>
                      <span className="muted">{planFacts(p, minutes.get(p.id))}</span>
                    </span>
                    <Arrow />
                  </button>
                </SwipeRow>
              ))}
            </ul>
          )}
        </section>
        <section>
          <SectionHead title="Aktywności" add="Dodaj aktywność" empty={here.length === 0} onAdd={addActivity} />
          {here.length > 0 && (
            <ul className="list surface-list">
              {here.map((a) => (
                <SwipeRow key={a.id} leaving={a.id === leaving} onSwipe={() => setOpen({ kind: 'remove-activity', activity: a })}>
                  <button onClick={() => setOpen({ kind: 'edit', activity: a })}>
                    <span className="activity-name">{a.name}</span>
                    {a.durationMin ? <span className="activity-time"> {a.durationMin} min</span> : null}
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
          plans={all.filter((p) => !p.weekdays.includes(day))}
          onNew={() => setOpen({ kind: 'new-plan' })}
          onFile={fromFile}
          onClose={close}
        />
      )}
      {open?.kind === 'new-plan' && <NewPlan day={day} onCreated={onOpenPlan} onClose={close} />}
      {open?.kind === 'activity' && (
        <PickActivity day={day} activities={elsewhere} onNew={() => setOpen({ kind: 'new-activity' })} onClose={close} />
      )}
      {open?.kind === 'new-activity' && <ActivityForm day={day} onClose={close} />}
      {open?.kind === 'edit' && <ActivityForm activity={open.activity} onClose={close} />}
      {open?.kind === 'remove-plan' && (
        <RemoveFromDay
          title={`Usunąć ${planTitle(open.plan.name).replace(/^plan/i, 'plan')} ${FROM_DAY[day]}?`}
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
        <RemoveActivity
          activity={open.activity}
          day={day}
          onRemove={() => {
            close();
            leave(open.activity.id, () => removeActivityFromDay(open.activity.id, day), FAILED);
          }}
          onClose={close}
        />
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

const otherDays = (days: Weekday[], day: Weekday): string =>
  days
    .filter((d) => d !== day)
    .map((d) => WEEKDAY_NAMES[d])
    .join(', ');

/** What stays when the plan is taken off this day. */
function planLeft(plan: Plan, day: Weekday): string {
  const others = otherDays(plan.weekdays, day);
  return others === ''
    ? `Plan zniknie tylko ${FROM_DAY[day]} i\u00a0trafi do dodatkowych planów. Historia treningów zostaje.`
    : `Plan zniknie tylko ${FROM_DAY[day]}. ${others.replace(/^./, (c) => c.toUpperCase())} i\u00a0historia treningów zostają bez zmian.`;
}

function RemoveActivity({ activity, day, onRemove, onClose }: { activity: Activity; day: Weekday; onRemove: () => void; onClose: () => void }) {
  const others = otherDays(activity.weekdays, day);
  return (
    <RemoveFromDay title={`Usunąć „${activity.name}” ${FROM_DAY[day]}?`} onRemove={onRemove} onClose={onClose}>
      {others === ''
        ? 'To jej jedyny dzień, więc aktywność zniknie całkiem. To, co już odhaczone, zostanie w\u00a0historii.'
        : `Aktywność zniknie tylko ${FROM_DAY[day]}. Zostaje: ${others}.`}
    </RemoveFromDay>
  );
}

/** The question before taking something off this day; the text says what stays. */
function RemoveFromDay({ title, onRemove, onClose, children }: { title: string; onRemove: () => void; onClose: () => void; children: string }) {
  return (
    <Dialog label={title} className="window" role="alertdialog" onClose={onClose}>
      <h2>{title}</h2>
      <p className="muted">{children}</p>
      <div className="row even">
        <button className="btn secondary cancel" onClick={onClose}>
          Anuluj
        </button>
        <button className="btn danger-btn" onClick={onRemove}>
          Usuń
        </button>
      </div>
    </Dialog>
  );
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
      setError(e instanceof Error ? e.message : 'Nie udało się zapisać');
    }
  }

  return (
    <Dialog label="Dodaj aktywność" className="window" onClose={onClose}>
      <WindowHead title="Dodaj aktywność" onClose={onClose} />
      <ul className="list surface-list link-list">
        {activities.map((a) => (
          <AddRow key={a.id} name={a.name} note={formatWeekdays(a.weekdays)} onClick={() => void pick(a)} />
        ))}
        <li className="tap-row">
          <button className="add-row" onClick={onNew}>
            <PlusIcon />
            Nowa aktywność
          </button>
        </li>
      </ul>
      {error && (
        <p className="error small" role="alert">
          {error}
        </p>
      )}
    </Dialog>
  );
}
