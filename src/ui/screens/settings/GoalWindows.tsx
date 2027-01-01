import { dateKey, formatNumber, saveGoalEndDate, saveGoalStart, saveGoalStartDate, saveGoalTarget, type BodyGoalView, type BodyMonths, type Measurement, type Metric } from '../../../core';
import { Dialog, TextField } from '../../components';
import { capital, dateOf, LAST_MONTHS, SHORT_DATE } from '../../format';
import { GoalFieldWindow } from './GoalFieldWindow';
import { T } from '../../texts';

/** "68,5 cm" */
export const withUnit = (value: number, { unit }: Metric): string => `${formatNumber(value)}\u00a0${unit}`;

const FIELD = {
  start: { title: T.goal.start, save: saveGoalStart, ...T.goal.enterStart },
  target: { title: T.goal.title, save: saveGoalTarget, ...T.goal.enterTarget },
};

/** The start or the target. `proposed`: the measurement from the start date, to be the start if it is saved. */
export function GoalValueWindow({
  what,
  metric,
  start,
  target,
  now,
  proposed,
  onClose,
}: {
  what: 'start' | 'target';
  metric: Metric;
  start: number | null;
  target: number | null;
  now: Measurement | null;
  proposed?: Measurement;
  onClose: () => void;
}) {
  const { title, save, ...labels } = FIELD[what];
  const value = proposed?.value ?? (what === 'start' ? start : target);
  const known = [proposed && T.goal.measuredOn(SHORT_DATE.format(dateOf(proposed.date))), what === 'target' && start !== null && T.goal.startIs(withUnit(start, metric)), now && T.goal.nowAmount(withUnit(now.value, metric))].filter(Boolean);
  const hint = known.length > 0 ? capital(known.join(', ')) : T.goal.withoutStart;
  return (
    <GoalFieldWindow
      title={T.goal.fieldOf(title, `${metric.name[0]!.toLowerCase()}${metric.name.slice(1)}`)}
      initial={value === null ? '' : formatNumber(value)}
      hint={() => hint}
      lost={T.goal.valueLost}
      onSave={async (typed) => {
        await save(typed);
        onClose();
      }}
      onClose={onClose}
    >
      {({ value, invalid, onChange, onEnter }) => (
        <TextField
          label={labels[metric.unit]}
          unit={metric.unit}
          inputMode="decimal"
          value={value}
          invalid={invalid}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && onEnter()}
        />
      )}
    </GoalFieldWindow>
  );
}

/** The start date or the end date; both can be left out. */
export function GoalDateWindow({
  what,
  date,
  months,
  onStart,
  onClose,
}: {
  what: 'startDate' | 'endDate';
  date: string | null;
  months: BodyMonths;
  /** The start date is saved, and on that day the measurement was not the one that is the start now. */
  onStart: (then: Measurement) => void;
  onClose: () => void;
}) {
  const starts = what === 'startDate';
  return (
    <GoalFieldWindow
      title={starts ? T.goal.startDate : T.goal.endDate}
      initial={date ?? ''}
      hint={(chosen) => (!starts ? undefined : chosen ? T.goal.countsFromDay : T.goal.countsFromPeriod(LAST_MONTHS[months]))}
      lost={T.goal.dateLost}
      onSave={async (chosen) => {
        if (starts) {
          const then = await saveGoalStartDate(chosen || null);
          if (then && chosen !== date) return onStart(then);
        } else await saveGoalEndDate(chosen || null);
        onClose();
      }}
      onClose={onClose}
    >
      {({ value, invalid, onChange }) => (
        <div className={value ? 'date-field' : 'date-field undated'}>
          <TextField
            label={T.goal.day}
            type="date"
            max={starts ? dateKey(new Date()) : undefined}
            value={value}
            invalid={invalid}
            onChange={(e) => onChange(e.target.value)}
          />
          {value ? (
            <button className="no-date" onClick={() => onChange('')}>
              {T.goal.noDate}
            </button>
          ) : (
            <span className="none-text" aria-hidden="true">
              {T.dates.none}
            </span>
          )}
        </div>
      )}
    </GoalFieldWindow>
  );
}

/** Ending can be done at any time; it takes nothing away, so the main button is the one that ends. */
export function FinishGoal({ metric, view: { now, target, percent }, onFinish, onClose }: { metric: Metric; view: BodyGoalView; onFinish: () => void; onClose: () => void }) {
  const title = T.goal.askFinish;
  return (
    <Dialog label={title} className="window" role="alertdialog" onClose={onClose}>
      <h2>{title}</h2>
      <p className="muted">
        <span className="main-text">
          {now === null
            ? T.goal.stateWithout(metric.name, withUnit(target, metric))
            : T.goal.state(metric.name, withUnit(now, metric), withUnit(target, metric), percent)}
        </span>
        {T.goal.chartStays}
      </p>
      <div className="row even">
        <button className="btn secondary cancel" onClick={onClose}>
          {T.common.cancel}
        </button>
        <button className="btn" onClick={onFinish}>
          {T.common.finish}
        </button>
      </div>
    </Dialog>
  );
}
