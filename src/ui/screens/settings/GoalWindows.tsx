import { dateKey, formatNumber, saveGoalEndDate, saveGoalStart, saveGoalStartDate, saveGoalTarget, type BodyGoalView, type BodyMonths, type Measurement, type Metric } from '../../../core';
import { Dialog, TextField } from '../../components';
import { capital, dateOf, LAST_MONTHS, SHORT_DATE } from '../../format';
import { GoalFieldWindow } from './GoalFieldWindow';

/** "68,5 cm" */
export const withUnit = (value: number, { unit }: Metric): string => `${formatNumber(value)}\u00a0${unit}`;

const FIELD = {
  start: { title: 'Start', save: saveGoalStart, cm: 'Wpisz początkowy obwód', kg: 'Wpisz początkową wagę' },
  target: { title: 'Cel', save: saveGoalTarget, cm: 'Wpisz docelowy obwód', kg: 'Wpisz docelową wagę' },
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
  const known = [proposed && `pomiar z\u00a0${SHORT_DATE.format(dateOf(proposed.date))}`, what === 'target' && start !== null && `start ${withUnit(start, metric)}`, now && `teraz ${withUnit(now.value, metric)}`].filter(Boolean);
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
      title={starts ? 'Data startu' : 'Data celu'}
      initial={date ?? ''}
      hint={(chosen) => (!starts ? undefined : chosen ? 'Od tego dnia liczy się zmiana i\u00a0wykres.' : `Zmiana i\u00a0wykres: z\u00a0${LAST_MONTHS[months]}.`)}
      lost="Zmiana daty przepadnie."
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
            label="Dzień"
            type="date"
            max={starts ? dateKey(new Date()) : undefined}
            value={value}
            invalid={invalid}
            onChange={(e) => onChange(e.target.value)}
          />
          {value ? (
            <button className="no-date" onClick={() => onChange('')}>
              Bez daty
            </button>
          ) : (
            <span className="none-text" aria-hidden="true">
              bez daty
            </span>
          )}
        </div>
      )}
    </GoalFieldWindow>
  );
}

/** Ending can be done at any time; it takes nothing away, so the main button is the one that ends. */
export function FinishGoal({ metric, view: { now, target, percent }, onFinish, onClose }: { metric: Metric; view: BodyGoalView; onFinish: () => void; onClose: () => void }) {
  const title = 'Zakończyć cel?';
  return (
    <Dialog label={title} className="window" role="alertdialog" onClose={onClose}>
      <h2>{title}</h2>
      <p className="muted">
        <span className="main-text">
          {now === null
            ? `${metric.name}: cel ${withUnit(target, metric)}, jeszcze bez pomiarów.`
            : `${metric.name}: ${withUnit(now, metric)}, cel ${withUnit(target, metric)}. To ${percent}% drogi.`}
        </span>
        Wykres zostanie w&nbsp;„Postępy” › „Cel” do następnego celu. Pomiary się nie zmienią.
      </p>
      <div className="row even">
        <button className="btn secondary cancel" onClick={onClose}>
          Anuluj
        </button>
        <button className="btn" onClick={onFinish}>
          Zakończ
        </button>
      </div>
    </Dialog>
  );
}
