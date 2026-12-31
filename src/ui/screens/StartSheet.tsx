import { useState } from 'react';
import { startWorkout, usePlanTimes, type Plan, type TrainingHome } from '../../core';
import { CheckIcon, Dialog } from '../components';
import { planFacts, planTitle } from '../format';
import { SwipeCards } from '../SwipeCards';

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

/** Plans on a card; the others on the next ones, swiped sideways. */
const ROWS = 3;

/**
 * Any plan on any day, from the bottom of the screen, near the thumb. The next one in the queue is
 * at the top and chosen at first; the orange button names the chosen one, as it may be out of view.
 */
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
  const [card, setCard] = useState(0);
  const { start, error } = useStartWorkout(onStarted);
  if (!times) return null;

  const plans = home.startPlans;
  const picked = plans.find((c) => c.plan.id === pickedId)?.plan;
  /** Only a real time: a plan without a finished workout has none. */
  const minutesOf = (plan: Plan) => {
    const time = times.find((t) => t.plan.id === plan.id)?.time;
    return time && time.workouts > 0 ? time.minutes : undefined;
  };
  const title = plans.length === 0 ? 'Nie ma jeszcze czego zacząć' : 'Jaki trening?';

  return (
    <Dialog label={title} className="sheet start-sheet" onClose={onClose}>
      <h2>{title}</h2>
      {plans.length === 0 ? (
        <p className="muted">Dodaj plan i jego ćwiczenia w zakładce Plany.</p>
      ) : (
        <div role="radiogroup" aria-label="Plan treningu">
          <SwipeCards
            className="start-plans"
            items={plans}
            fixed={ROWS}
            card={card}
            onCard={setCard}
            row={({ plan, inQueue }) => (
              <li key={plan.id} role="none">
                <button role="radio" aria-checked={plan.id === pickedId} onClick={() => setPickedId(plan.id)}>
                  <span className="start-plan">
                    <span className="start-plan-name">
                      <b>{planTitle(plan.name)}</b>{' '}
                      {inQueue && <span className="start-next">następny </span>}
                    </span>
                    <span className="start-facts">{planFacts(plan, minutesOf(plan))}</span>
                  </span>
                  <span className="start-mark" aria-hidden="true">
                    {plan.id === pickedId && <CheckIcon />}
                  </span>
                </button>
              </li>
            )}
          />
        </div>
      )}
      {error && (
        <p className="error small" role="alert">
          {error}
        </p>
      )}
      <div className="start-actions">
        <button className="btn raised cancel" onClick={onClose}>
          Anuluj
        </button>
        {plans.length === 0 ? (
          <button className="btn action" onClick={onOpenPlans}>
            Przejdź do planów
          </button>
        ) : (
          <button className="btn action" disabled={!picked} onClick={() => picked && void start(picked)}>
            <span>Zacznij trening</span> {picked && <span className="start-chosen">{planTitle(picked.name)}</span>}
          </button>
        )}
      </div>
    </Dialog>
  );
}
