import { useState } from 'react';
import { addDoneActivity, errorText, useTrainingHome, type DayActivity, type DayWorkout } from '../../core';
import { Dialog } from '../components';
import { planFacts } from '../format';
import { ActivityForm } from './ActivityWindows';
import { dayAndMonth } from './DayHistory';
import { AddRow, WindowHead } from './plan/PlanWindows';
import { RemoveFromDay } from './RemoveFromDay';
import { T } from '../texts';

/** An activity done on a past day: one of those in use, or a new one, only for that day. */
export function AddDoneActivity({ date, others, onClose }: { date: string; others: DayActivity[]; onClose: () => void }) {
  const [creating, setCreating] = useState(others.length === 0);
  const [error, setError] = useState<string | null>(null);
  const title = T.day.addActivity;

  if (creating) return <ActivityForm onlyOn={{ date, name: dayAndMonth(date) }} onClose={onClose} />;

  async function pick(id: string) {
    try {
      await addDoneActivity(id, date);
      onClose();
    } catch (e) {
      setError(errorText(e, T.common.notSaved));
    }
  }

  return (
    <Dialog label={title} className="window" onClose={onClose}>
      <WindowHead title={title} onClose={onClose} />
      <ul className="list surface-list link-list">
        {others.map((a) => (
          <AddRow key={a.id} name={a.name} note={a.durationMin === null ? '' : T.units.inMinutes(a.durationMin)} onClick={() => void pick(a.id)} />
        ))}
        <AddRow name={T.activity.create} note={T.day.onlyOn(dayAndMonth(date))} onClick={() => setCreating(true)} />
      </ul>
      {error && (
        <p className="error small" role="alert">
          {error}
        </p>
      )}
    </Dialog>
  );
}

/** The question before deleting a workout: its results are lost. */
export function DeleteWorkout({
  workout: { planName, setCount },
  date,
  onDelete,
  onClose,
}: {
  workout: Pick<DayWorkout, 'planName' | 'setCount'>;
  date: string;
  onDelete: () => void;
  onClose: () => void;
}) {
return (
    <RemoveFromDay title={T.day.deleteWorkout(planName)} onRemove={onDelete} onClose={onClose}>
      {T.day.workoutGone(dayAndMonth(date), setCount)}
      <br />
      <strong>{T.common.noUndo}</strong>
    </RemoveFromDay>
  );
}

/** Which plan was done; its page is opened next, nothing is saved yet. */
export function PickPastPlan({ onPick, onClose }: { onPick: (planId: string) => void; onClose: () => void }) {
  const home = useTrainingHome();
  const title = T.day.addWorkout;
  if (!home) return null;
  return (
    <Dialog label={title} className="window" onClose={onClose}>
      <WindowHead title={title} onClose={onClose} />
      {home.otherPlans.length === 0 ? (
        <p className="muted hint">{T.day.noPlans}</p>
      ) : (
        <ul className="list surface-list link-list">
          {home.otherPlans.map(({ plan }) => (
            <AddRow key={plan.id} name={plan.name} note={planFacts(plan, undefined)} onClick={() => onPick(plan.id)} />
          ))}
        </ul>
      )}
    </Dialog>
  );
}
