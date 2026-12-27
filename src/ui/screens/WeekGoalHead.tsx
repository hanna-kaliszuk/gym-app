import { plural, type WeekSummary } from '../../core';

/** "Ten tydzień   1 z 2 treningów" (without a goal: "1 trening"). */
export function WeekGoalHead({
  week: { workoutsDone: done, workoutsPlanned: planned },
  tick = false,
}: {
  week: WeekSummary;
  /** Marks a met goal here. */
  tick?: boolean;
}) {
  return (
    <div className="goal-head">
      <h2>Ten tydzień</h2>
      <p>
        {tick && planned > 0 && done >= planned && (
          <span className="goal-tick" role="img" aria-label="Cel osiągnięty:">
            ✓{' '}
          </span>
        )}
        <strong>{done}</strong>{' '}
        {planned > 0
          ? `z ${planned} ${plural(planned, 'treningu', 'treningów', 'treningów')}`
          : plural(done, 'trening', 'treningi', 'treningów')}
      </p>
    </div>
  );
}
