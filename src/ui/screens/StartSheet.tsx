import { useState } from 'react';
import { startWorkout, usePlanTimes, type Plan, type TrainingHome } from '../../core';
import { Dialog } from '../components';
import { planFacts, planTitle } from '../format';

/** Starts a workout; `error` is ready to show. */
export function useStartWorkout(onStarted: () => void) {
  const [error, setError] = useState<string | null>(null);
  async function start(plan: Plan) {
    setError(null);
    try {
      await startWorkout(plan);
      onStarted();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się rozpocząć treningu');
    }
  }
  return { start, error };
}

/** Any plan on any day: the next one in the queue is chosen, always in the same order. */
export function StartSheet({
  home,
  onStarted,
  onOpenPlans,
  onClose,
}: {
  home: TrainingHome;
  onStarted: () => void;
  onOpenPlans: () => void;
  onClose: () => void;
}) {
  const times = usePlanTimes();
  const [pickedId, setPickedId] = useState(home.defaultPlan?.id);
  const { start, error } = useStartWorkout(onStarted);
  if (!times) return null;

  const choices = [...home.otherPlans].sort((a, b) => a.plan.name.localeCompare(b.plan.name, 'pl', { numeric: true }));
  const picked = choices.find((c) => c.plan.id === pickedId)?.plan;

  return (
    <Dialog label="Wybór treningu" className="sheet" onClose={onClose}>
      {choices.length === 0 ? (
        <>
          <h2>Nie ma jeszcze czego zacząć</h2>
          <p className="muted">Dodaj plan i jego ćwiczenia w zakładce Plany.</p>
          <button className="btn" onClick={onOpenPlans}>
            Przejdź do planów
          </button>
        </>
      ) : (
        <>
          <h2>Jaki trening?</h2>
          <div className="plan-choice" role="radiogroup" aria-label="Plan treningu">
            {choices.map(({ plan, inQueue }) => (
              <button key={plan.id} role="radio" aria-checked={plan.id === pickedId} onClick={() => setPickedId(plan.id)}>
                <span className="radio-mark" aria-hidden="true" />
                <span>
                  <strong>{planTitle(plan.name)}</strong>
                  <span className="muted small">
                    {inQueue && 'następny · '}
                    {planFacts(plan, times.find((t) => t.plan.id === plan.id)?.time.minutes)}
                  </span>
                </span>
              </button>
            ))}
          </div>
          <button className="btn" disabled={!picked} onClick={() => picked && void start(picked)}>
            Zacznij trening
          </button>
          {error && (
            <p className="error small" role="alert">
              {error}
            </p>
          )}
        </>
      )}
      <button className="btn quiet" onClick={onClose}>
        Anuluj
      </button>
    </Dialog>
  );
}
