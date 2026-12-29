import { useState } from 'react';
import { addDoneActivity, plural, useTrainingHome, type DayActivity, type DayWorkout } from '../../core';
import { Dialog } from '../components';
import { planFacts } from '../format';
import { ActivityForm } from './ActivityWindows';
import { dayAndMonth } from './DayHistory';
import { AddRow, WindowHead } from './plan/PlanWindows';
import { RemoveFromDay } from './RemoveFromDay';

/** An activity done on a past day: one of those in use, or a new one, only for that day. */
export function AddDoneActivity({ date, others, onClose }: { date: string; others: DayActivity[]; onClose: () => void }) {
  const [creating, setCreating] = useState(others.length === 0);
  const [error, setError] = useState<string | null>(null);
  const title = 'Dodaj aktywność';

  if (creating) return <ActivityForm onlyOn={{ date, name: dayAndMonth(date) }} onClose={onClose} />;

  async function pick(id: string) {
    try {
      await addDoneActivity(id, date);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się zapisać');
    }
  }

  return (
    <Dialog label={title} className="window" onClose={onClose}>
      <WindowHead title={title} onClose={onClose} />
      <ul className="list surface-list link-list">
        {others.map((a) => (
          <AddRow key={a.id} name={a.name} note={a.durationMin === null ? '' : `${a.durationMin} min`} onClick={() => void pick(a.id)} />
        ))}
        <AddRow name="Nowa aktywność" note={`tylko ${dayAndMonth(date)}`} onClick={() => setCreating(true)} />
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
  const results = setCount > 0 ? ` razem z\u00a0wynikami (${setCount}\u00a0${plural(setCount, 'seria', 'serie', 'serii')})` : '';
  return (
    <RemoveFromDay title={`Usunąć trening „${planName}”?`} onRemove={onDelete} onClose={onClose}>
      {`Trening z\u00a0${dayAndMonth(date)} zniknie${results}. Kolejka planów, propozycje ciężaru i\u00a0rekordy wrócą do stanu sprzed niego.`}
      <br />
      <strong>Tej operacji nie da się cofnąć!</strong>
    </RemoveFromDay>
  );
}

/** Which plan was done; its page is opened next, nothing is saved yet. */
export function PickPastPlan({ onPick, onClose }: { onPick: (planId: string) => void; onClose: () => void }) {
  const home = useTrainingHome();
  const title = 'Dodaj trening';
  if (!home) return null;
  return (
    <Dialog label={title} className="window" onClose={onClose}>
      <WindowHead title={title} onClose={onClose} />
      {home.otherPlans.length === 0 ? (
        <p className="muted hint">Nie ma jeszcze planu z&nbsp;ćwiczeniami. Dodaj go w&nbsp;zakładce Plany.</p>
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
