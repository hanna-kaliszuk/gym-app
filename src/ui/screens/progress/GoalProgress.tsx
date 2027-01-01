import { useRef, type ReactNode } from 'react';
import { dateKey, formatNumber, useBodyGoal, type BodyGoalView, type Metric } from '../../../core';
import { GoalChart } from '../../charts/GoalChart';
import { RulerIcon } from '../../components';
import { dateOf, LONG_DATE, SHORT_DAY } from '../../format';
import { useKeptFocus } from '../../hooks';
import { withUnit } from '../settings/GoalWindows';
import { GoalDecision, GoalState } from './GoalDecision';
import { T } from '../../texts';

/** Postępy › „Cel”: the way to the one goal of the body, what is left and the pace. */
export function GoalProgress({ onMeasure, onSetGoal }: { onMeasure: () => void; onSetGoal: () => void }) {
  const data = useBodyGoal();
  const tab = useRef<HTMLDivElement>(null);
  const view = data?.goal?.view;
  const decide = view?.reached || view?.late;
  useKeptFocus(tab, !data ? null : decide ? 'decide' : view ? 'chart' : data.finished ? 'ended' : 'none');
  if (!data) return null;
  const { goal, finished } = data;
  const setGoal = goal ? T.goal.finishSetting : T.goal.set;

  return (
    <div className="goal-tab" ref={tab}>
      {goal && view && decide ? (
        // Another goal starts from the beginning.
        <GoalDecision key={goal.metric.id} goal={goal} view={view} months={data.months} />
      ) : goal?.view ? (
        <>
          <GoalCard metric={goal.metric} view={goal.view} />
          <div className="goal-facts">
            <Left view={goal.view} unit={goal.metric.unit} />
            <Pace view={goal.view} unit={goal.metric.unit} />
          </div>
        </>
      ) : finished ? (
        <GoalCard metric={finished.metric} view={finished.view} ended={finished.goal.reached ? T.goal.endedReached : T.goal.ended}>
          <button className="btn action" onClick={onSetGoal}>
            {goal ? setGoal : T.goal.setNew}
          </button>
        </GoalCard>
      ) : goal?.missing === 'measurement' ? (
        <GoalState
          target="hollow"
          title={T.goal.addFirst}
          label={T.goal.addFirst}
          sentence={T.goal.startsWith(goal.metric.name.toLowerCase())}
        />
      ) : (
        <GoalState
          target="hollow"
          title={goal ? T.goal.notReady : T.goal.none}
          label={goal ? T.goal.notReady : T.goal.none}
          sentence={goal ? T.goal.noTarget(goal.metric.name) : T.goal.chooseFirst}
        >
          <button className="btn action" onClick={onSetGoal}>
            {setGoal}
          </button>
        </GoalState>
      )}
      {/* The last day is the last chance to measure: orange, on that day only. */}
      <button className={view?.lastDay ? 'btn action measure' : 'btn raised measure'} onClick={onMeasure}>
        <RulerIcon />
        {T.goal.addMeasurements}
      </button>
    </div>
  );
}

/**
 * `ended`: a goal of the past, paler; there are no tiles then, so the card is higher, with its button (`children`) inside.
 * Not `named`: the page already has the name as its title, so how the goal ended stands in its place.
 */
export function GoalCard({ metric, view, ended, named = true, children }: { metric: Metric; view: BodyGoalView; ended?: string; named?: boolean; children?: ReactNode }) {
  const { start, target, now, percent, level, endDate } = view;
  const label = T.goal.chart(
    metric.name.toLowerCase(),
    now === null ? null : withUnit(now, metric),
    withUnit(start, metric),
    withUnit(target, metric),
    endDate ? LONG_DATE.format(dateOf(endDate)) : null,
  );
  return (
    <section className={ended ? 'goal-card ended' : 'goal-card'} data-level={level} aria-label={T.goal.card(metric.name.toLowerCase())} tabIndex={-1}>
      {/* Another goal: the line draws itself again. */}
      <GoalChart key={`${metric.id} ${start} ${target}`} view={view} ended={ended !== undefined} unit={metric.unit} label={label} />
      <h2>{named ? metric.name : ended}</h2>
      <p className="percent">{percent}%</p>
      {ended && named && <p className="ended-note">{ended}</p>}
      {children && <div className="goal-actions">{children}</div>}
    </section>
  );
}

const Amount = ({ children, unit }: { children: ReactNode; unit: string }) => (
  <b>
    {children}
    <span>{unit}</span>
  </b>
);

/** One for every 4% of the way. */
const BARS = 25;

function Left({ view: { left, lastDay, level, percent }, unit }: { view: BodyGoalView; unit: string }) {
  const title = lastDay ? T.goal.lastDay : T.goal.left;
  const value = formatNumber(left.value);
  const long = lastDay ? value.length > 3 : `${left.days ?? ''}${value}`.length > 5;
  return (
    <section className="goal-fact" data-level={level} aria-label={title}>
      <h2>{title}</h2>
      <p className={long ? 'amounts long' : 'amounts'}>
        {lastDay ? <span className="missing">{T.goal.missing}</span> : left.days !== null && <Amount unit={T.goal.daysWord(left.days)}>{left.days}</Amount>}{' '}
        <Amount unit={unit}>{value}</Amount>
      </p>
      <div className="goal-bars" aria-hidden="true">
        {Array.from({ length: BARS }, (_, i) => (
          <i key={i} className={i < Math.floor((percent * BARS) / 100) ? 'full' : ''} />
        ))}
      </div>
    </section>
  );
}

/** When the pace will be there: "pokaże się po pomiarze od 12 sty". */
function paceSoon(from: string | null): string {
  if (from === null) return T.goal.paceAfterTwo;
  if (from <= dateKey(new Date())) return T.goal.paceAfterNew;
  return T.goal.paceAfter(SHORT_DAY.format(dateOf(from)).replace(' ', '\u00a0'));
}

function Pace({ view: { pace, endDate }, unit }: { view: BodyGoalView; unit: string }) {
  const value = pace.value === null ? null : `${pace.value < 0 ? '−' : ''}${formatNumber(Math.abs(pace.value))}`;
  return (
    <section className="goal-fact" data-level={pace.level ?? undefined} aria-label={T.goal.pace}>
      <h2>{T.goal.pace}</h2>
      {value === null ? (
        <p className="soon">{paceSoon(pace.from)}</p>
      ) : (
        <div className="pace">
          <p className={value.length > 3 ? 'long' : undefined}>
            <Amount unit={unit}>{value}</Amount>
          </p>
          {pace.part === null && endDate === null ? <p className="undated">{T.goal.noEndDate}</p> : <Dial part={pace.part} />}
        </div>
      )}
    </section>
  );
}

const onArc = (part: number, r: number) => `${(38 - r * Math.cos(part * Math.PI)).toFixed(1)} ${(38 - r * Math.sin(part * Math.PI)).toFixed(1)}`;

/** The right end is the pace that is needed. Without `part` there is nothing to show: no needle. */
function Dial({ part }: { part: number | null }) {
  return (
    <svg
      className="dial"
      viewBox="0 0 76 44"
      {...(part === null ? { 'aria-hidden': true } : { role: 'img', 'aria-label': part === 1 ? T.goal.paceEnough : T.goal.pacePart(Math.round(part * 100)) })}
    >
      <path className="scale" d="M6 38A32 32 0 0 1 70 38" />
      {part !== null && (
        <>
          {part > 0 && <path className="part" d={`M6 38A32 32 0 0 1 ${onArc(part, 32)}`} />}
          <path className="needle" d={`M38 38L${onArc(part, 21)}`} />
          <circle cx="38" cy="38" r="4.5" />
        </>
      )}
    </svg>
  );
}
