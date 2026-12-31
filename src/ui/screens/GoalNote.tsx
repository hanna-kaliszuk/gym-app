import { useBodyGoal, type GoalNews } from '../../core';
import { withUnit } from './settings/GoalWindows';

const TITLE: Record<GoalNews, string> = { lastDay: 'Dziś termin celu', late: 'Termin celu minął', reached: 'Cel zrealizowany' };

/** The last thing on „Dziś”, only when there is something to say about the goal. A tap opens it in „Postępy”. */
export function GoalNote({ onOpen }: { onOpen: () => void }) {
  const news = useBodyGoal()?.news;
  if (!news) return null;
  const { kind, metric, view } = news;
  const left = withUnit(view.left.value, metric);
  const said = kind === 'reached' ? withUnit(view.now ?? view.target, metric) : kind === 'late' ? `zabrakło ${left}` : `brakuje ${left}`;

  return (
    <button className="goal-note" data-level={view.level} onClick={onOpen}>
      <Target hit={kind === 'reached'} />
      <span>
        <b>{TITLE[kind]}</b>{' '}
        <span className="said">
          {metric.name}: {said}
        </span>
        {kind === 'lastDay' && (
          <>
            {' '}
            <strong>Dodaj dziś pomiar</strong>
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
      <circle className="ring" r="22" />
      <circle className="gap" r="16" />
      <circle className="ring" r="10.5" />
      <circle className="gap" r="4" />
      {hit && (
        <>
          <path className="edge" d="M0 0L-27 -27" />
          <path d="M0 0L-27 -27M-20 -20v-9M-20 -20h-9M-26 -26v-8M-26 -26h-8" />
        </>
      )}
    </svg>
  );
}
