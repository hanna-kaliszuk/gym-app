import { formatNumber, saveGoalStart, saveGoalTarget, type Measurement, type Metric } from '../../../core';
import { TextField } from '../../components';
import { capital } from '../../format';
import { GoalFieldWindow } from './GoalFieldWindow';

/** "68,5 cm" */
export const withUnit = (value: number, { unit }: Metric): string => `${formatNumber(value)}\u00a0${unit}`;

const FIELD = {
  start: { title: 'Start', save: saveGoalStart, cm: 'Wpisz początkowy obwód', kg: 'Wpisz początkową wagę' },
  target: { title: 'Cel', save: saveGoalTarget, cm: 'Wpisz docelowy obwód', kg: 'Wpisz docelową wagę' },
};

/** The start or the target. */
export function GoalValueWindow({
  what,
  metric,
  start,
  target,
  now,
  onClose,
}: {
  what: 'start' | 'target';
  metric: Metric;
  start: number | null;
  target: number | null;
  now: Measurement | null;
  onClose: () => void;
}) {
  const { title, save, ...labels } = FIELD[what];
  const value = what === 'start' ? start : target;
  const known = [what === 'target' && start !== null && `start ${withUnit(start, metric)}`, now && `teraz ${withUnit(now.value, metric)}`].filter(Boolean);
  const hint = known.length > 0 ? capital(known.join(', ')) : 'Bez startu liczy się pierwszy pomiar.';
  return (
    <GoalFieldWindow
      title={`${title}: ${metric.name[0]!.toLowerCase()}${metric.name.slice(1)}`}
      initial={value === null ? '' : formatNumber(value)}
      hint={() => hint}
      lost="Wpisana wartość przepadnie."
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
