import { useBodyGoal, type GoalNews } from '../../core';
import { TargetRings } from '../charts/Target';
import { withUnit } from './settings/GoalWindows';
import { T } from '../texts';

const TITLE: Record<GoalNews, string> = { lastDay: T.goal.lastDayNote, late: T.goal.late, reached: T.goal.reached };

/** The last thing on „Dziś”, only when there is something to say about the goal. A tap opens it in „Postępy”. */
export function GoalNote({ onOpen }: { onOpen: () => void }) {
  const news = useBodyGoal()?.news;
  if (!news) return null;
  const { kind, metric, view } = news;
  const left = withUnit(view.left.value, metric);
  const said = kind === 'reached' ? T.goal.nowIs(metric.name, withUnit(view.now ?? view.target, metric)) : kind === 'late' ? T.goal.wasMissing(metric.name, left) : T.goal.isMissing(metric.name, left);

  return (
    <button className="goal-note" data-level={view.level} onClick={onOpen}>
      <Target hit={kind === 'reached'} />
      <span>
        <b>{TITLE[kind]}</b>{' '}
        <span className="said">{said}</span>
        {kind === 'lastDay' && (
          <>
            {' '}
            <strong>{T.goal.measureToday}</strong>
          </>
        )}
      </span>
      <svg className="go" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9.5 5.5l6.5 6.5-6.5 6.5" />
      </svg>
    </button>
  );
}

/** The target of the chart in „Cel”. `hit`: with an arrow in it. */
function Target({ hit }: { hit: boolean }) {
  return (
    <svg className="target" viewBox={hit ? '-37 -37 60 60' : '-25 -25 50 50'} aria-hidden="true">
      <TargetRings hit={hit} />
    </svg>
  );
}
