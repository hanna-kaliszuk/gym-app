import { useGoalProgress, type WeekOfYear } from '../../../core';
import { T } from '../../texts';

/** The weekly goal and the streak, next to each other. Nothing without training days: there is no goal then. */
export function GoalTiles() {
  const data = useGoalProgress();
  if (!data || data.goal === 0) return null;
  const { done, goal, streak, year } = data;
  return (
    <div className="goal-tiles">
      <section className="progress-card" aria-label={T.progress.weeklyGoal}>
        <h2>{T.progress.weeklyGoal}</h2>
        <div className="goal-now">
          <p>
            {T.common.ofAll(<b>{done}</b>, goal)}
          </p>
          <div className="goal-parts" aria-hidden="true">
            {Array.from({ length: goal }, (_, i) => (
              <i key={i} className={i < done ? 'full' : ''} />
            ))}
          </div>
        </div>
      </section>
      <section className="progress-card streak" aria-label={T.progress.streak}>
        <h2>{T.progress.streak}</h2>
        <StreakRing weeks={streak} year={year} />
      </section>
    </div>
  );
}

const SIZE = 84;
const point = (angle: number, r: number) =>
  `${(SIZE / 2 + r * Math.sin(angle)).toFixed(2)} ${(SIZE / 2 - r * Math.cos(angle)).toFixed(2)}`;

/** The weeks in a row, inside a ring with a mark for each week of the year: orange when its goal was met. */
function StreakRing({ weeks, year }: { weeks: number; year: WeekOfYear[] }) {
  const met = year.filter((w) => w.met).length;
return (
    <div className="streak-ring" role="img" aria-label={T.progress.streakWords(weeks, met)}>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
        {year.map((w, i) => {
          const angle = ((i + 0.5) / year.length) * 2 * Math.PI; // from the top, clockwise
          return <path key={w.weekStart.getTime()} className={w.met ? 'met' : ''} d={`M${point(angle, 33.5)}L${point(angle, 40.5)}`} />;
        })}
      </svg>
      <b>{weeks}</b>
      <span>{T.progress.weeksShort}</span>
    </div>
  );
}
