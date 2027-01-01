import { useId, useRef, useState, type ReactNode } from 'react';
import { finishGoal, formatNumber, type BodyGoalData, type BodyGoalView } from '../../../core';
import { TargetRings } from '../../charts/Target';
import { useKeptFocus } from '../../hooks';
import { GoalDateWindow } from '../settings/GoalWindows';
import { T } from '../../texts';

type FollowedGoal = NonNullable<BodyGoalData['goal']>;

/** In place of the chart and the tiles once the goal is reached, or its date has passed: what now? */
export function GoalDecision({ goal: { metric, settings }, view, months }: { goal: FollowedGoal; view: BodyGoalView; months: BodyGoalData['months'] }) {
  const { start, target, now, reached, left, way } = view;
  const [asking, setAsking] = useState(false);
  const [extending, setExtending] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const place = useRef<HTMLDivElement>(null);
  const ask = asking && !reached;
  useKeptFocus(place, ask);

  // The card goes away by itself, once the end is saved.
  const finish = () => {
    if (saving) return;
    setSaving(true);
    setFailed(false);
    finishGoal()
      .catch(() => setFailed(true))
      .finally(() => setSaving(false));
  };
  const name = metric.name.toLowerCase();
  const amount = (value: number) => `${formatNumber(value)}\u00a0${metric.unit}`;

  return (
    <div ref={place}>
      {reached ? (
        <GoalState
          key="reached"
          name={metric.name}
          level={view.level}
          target="hit"
          title={T.goal.reached}
          label={T.goal.reachedOf(name)}
          line={
            <span role="img" aria-label={T.goal.fromTo(amount(start), amount(now ?? target))}>
              {formatNumber(start)} → {amount(now ?? target)}
            </span>
          }
          failed={failed}
        >
          <button className="btn action" onClick={finish}>
            {T.goal.finish}
          </button>
        </GoalState>
      ) : ask ? (
        <GoalState
          key="ask"
          name={metric.name}
          level={view.level}
          target="plain"
          title={T.goal.askFinish}
          label={T.goal.askFinishOf(metric.name)}
          sentence={T.goal.cannotExtendLater}
          failed={failed}
        >
          {/* „Anuluj” stands where „Zakończ” was, so a double tap never ends the goal. */}
          <button
            className="btn raised"
            onClick={() => {
              setAsking(false);
              setFailed(false);
            }}
          >
            {T.common.cancel}
          </button>
          <button className="btn action" onClick={finish}>
            {T.common.finish}
          </button>
        </GoalState>
      ) : (
        <GoalState
          key="late"
          name={metric.name}
          level={view.level}
          target="plain"
          title={T.goal.late}
          label={T.goal.lateOf(name)}
          // Moved away from the target: more is missing than the whole way, so „z” would make no sense.
          line={now === null ? T.goal.noMeasurements : left.value > way ? T.goal.lacked(amount(left.value)) : T.goal.lackedOf(formatNumber(left.value), amount(way))}
        >
          <button className="btn raised" onClick={() => setAsking(true)}>
            {T.common.finish}
          </button>
          <button className="btn action" onClick={() => setExtending(true)}>
            {T.goal.extend}
          </button>
        </GoalState>
      )}
      {extending && <GoalDateWindow what="endDate" date={settings.endDate} months={months} onStart={() => {}} onClose={() => setExtending(false)} />}
    </div>
  );
}

/**
 * One card as high as the chart with the tiles, so that „Dodaj pomiary” under it stays where it was:
 * a large target, a title, one line under it and the buttons at the bottom.
 */
export function GoalState({
  name,
  level,
  target,
  title,
  label,
  line,
  sentence,
  failed = false,
  children,
}: {
  /** The measurement, in the corner; none without a goal. */
  name?: string;
  level?: number;
  target: 'hit' | 'plain' | 'hollow';
  title: string;
  /** For a screen reader, when the card comes in place of another one. */
  label: string;
  /** In capitals. */
  line?: ReactNode;
  sentence?: ReactNode;
  failed?: boolean;
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <section className="goal-card whole" data-level={level} aria-label={label} aria-describedby={id} tabIndex={-1}>
      {name && <h2>{name}</h2>}
      {target === 'hollow' ? (
        <svg className="target hollow" viewBox="-31 -31 62 62" aria-hidden="true">
          <circle r="21" />
          <circle r="13.5" />
          <circle r="6" />
        </svg>
      ) : (
        <svg className="target" viewBox={target === 'hit' ? '-37 -37 74 62' : '-31 -31 62 62'} aria-hidden="true">
          <TargetRings hit={target === 'hit'} />
        </svg>
      )}
      <p className="title" role="heading" aria-level={name ? 3 : 2}>
        {title}
      </p>
      <p id={id} className={line ? 'line' : 'sentence'}>
        {line ?? sentence}
      </p>
      <div className="rest">
        {failed && (
          <p className="error" role="alert">
            {T.common.notSavedRetry}
          </p>
        )}
      </div>
      {children && <div className="goal-actions">{children}</div>}
    </section>
  );
}
