import { plural, type WeekSummary } from '../../core';
import { CheckIcon } from '../components';

/** "Ten tydzień   2 z 3": done / planned, with a tick once the goal is met; without a goal "1 trening". */
export function WeekGoalHead({
  week: { workoutsDone: done, workoutsPlanned: planned },
  tick = false,
}: {
  week: WeekSummary;
  /** Marks a met goal here. */
  tick?: boolean;
}) {
  const met = planned > 0 && done >= planned;
  return (
    <div className="goal-head">
      <h2>Ten tydzień</h2>
      {planned > 0 ? (
        <p role="img" aria-label={`Treningi: ${done}, cel: ${planned}${met ? ', cel osiągnięty' : ''}`}>
          <strong>{done}</strong> z {planned}
          {tick && met && (
            <span className="goal-tick">
              <CheckIcon />
            </span>
          )}
        </p>
      ) : (
        <p>
          <strong>{done}</strong> {plural(done, 'trening', 'treningi', 'treningów')}
        </p>
      )}
    </div>
  );
}
