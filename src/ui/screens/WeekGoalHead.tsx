import { type WeekSummary } from '../../core';
import { CheckIcon } from '../components';
import { T } from '../texts';

/** "Ten tydzień   2 z 3": done / planned, with a tick once the goal is met; without a goal "1 trening". */
export function WeekGoalHead({
  week: { workoutsDone: done, workoutsPlanned: planned, goalMet: met },
  tick = false,
}: {
  week: WeekSummary;
  /** Marks a met goal here. */
  tick?: boolean;
}) {
  return (
    <div className="goal-head">
      <h2>{T.today.thisWeek}</h2>
      {planned > 0 ? (
        <p role="img" aria-label={T.today.goal(done, planned, met)}>
          {T.common.ofAll(<strong>{done}</strong>, planned)}
          {tick && met && (
            <span className="goal-tick">
              <CheckIcon />
            </span>
          )}
        </p>
      ) : (
        <p>
          <strong>{done}</strong> {T.today.workouts(done)}
        </p>
      )}
    </div>
  );
}
