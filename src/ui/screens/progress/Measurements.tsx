import { useState } from 'react';
import { dayBefore, formatNumber, measuredDay, nearestDay, useBodyReminders, useMeasurements, type MeasuredValue, type MeasurementsData, type ReminderState } from '../../../core';
import { MeasureChart } from '../../charts/MeasureChart';
import { CalendarIcon, ChevronIcon, PencilIcon, RulerIcon } from '../../components';
import { dateOf, dayOf } from '../../format';
import { withUnit } from '../settings/GoalWindows';
import { DayCalendar } from './DayCalendar';
import { MeasureWindow } from './MeasureWindow';
import { NextTime } from './NextTime';
import { T } from '../../texts';

/** What „Pomiary” shows; kept by the screen, so that coming back to the tab shows the same. */
export interface MeasurementsView {
  /** Without it the last day with measurements. */
  date?: string;
  /** The measurement with its chart open; without it none, as at first. */
  open?: string;
}

const longDay = (date: string) => dayOf(dateOf(date).getTime());

/** Postępy › „Pomiary”: adding first, then everything measured on one day. */
export function Measurements({ view, onView }: { view: MeasurementsView; onView: (view: MeasurementsView) => void }) {
  const data = useMeasurements();
  const reminder = useBodyReminders()?.measurements;
  const [window, setWindow] = useState<'add' | 'edit' | 'calendar' | null>(null);
  if (!data || !reminder) return null;
  const { days } = data;
  const close = () => setWindow(null);
  const show = (date?: string) => onView({ ...view, date });
  const date = view.date ?? days.at(-1);
  const before = date === undefined ? undefined : dayBefore(days, date);

  // The windows stay in one place: the first measurement saved changes what is behind them.
  return (
    <>
      <div className="measurements">
        {date === undefined || days.length === 0 ? <None onAdd={() => setWindow('add')} /> : <Day date={date} data={data} reminder={reminder} view={view} onView={onView} onOpen={setWindow} />}
      </div>
      {window === 'add' && <MeasureWindow onSaved={show} onClose={close} />}
      {window === 'edit' && date && <MeasureWindow date={date} onSaved={show} onDeleted={() => show(before)} onClose={close} />}
      {window === 'calendar' && date && (
        <DayCalendar
          days={days}
          date={date}
          mark={T.measure.mark}
          legend={T.measure.daysWith}
          onChoose={(chosen) => {
            show(chosen);
            close();
          }}
          onClose={close}
        />
      )}
    </>
  );
}

function None({ onAdd }: { onAdd: () => void }) {
  return (
    <section className="measure-none">
      <RulerIcon />
      <h2>{T.measure.none}</h2>
      <p>{T.measure.howTheyChange}</p>
      <button className="btn action" onClick={onAdd}>
        {T.measure.addFirst}
      </button>
    </section>
  );
}

function Day({
  date,
  data: { metrics, measurements, days, period },
  reminder,
  view,
  onView,
  onOpen,
}: {
  date: string;
  data: MeasurementsData;
  reminder: ReminderState;
  view: MeasurementsView;
  onView: (view: MeasurementsView) => void;
  onOpen: (window: 'add' | 'edit' | 'calendar') => void;
}) {
  const day = measuredDay(date, metrics, measurements, period);
  const near = nearestDay(days, date);

  return (
    <>
      <section className="measure-add" aria-label={T.measure.adding}>
        <NextTime next={T.measure.next} due={T.measure.due} reminder={reminder} />
        <button className="btn action" onClick={() => onOpen('add')}>
          <RulerIcon />
          {T.measure.add}
        </button>
      </section>
      <div className="measure-day">
        <h2>{longDay(date)}</h2>
        <button aria-label={T.measure.change} onClick={() => onOpen('edit')}>
          <PencilIcon />
        </button>
        <button className="choose-day" aria-label={T.measure.chooseDay} onClick={() => onOpen('calendar')}>
          <CalendarIcon />
        </button>
      </div>
      {day.values.length === 0 ? (
        <section className="measure-none">
          <h2>{T.measure.noneThatDay}</h2>
          <p>{T.measure.nothingSaved}</p>
          {near && (
            <button className="btn raised" onClick={() => onView({ ...view, date: near })}>
              {T.measure.show(longDay(near))}
            </button>
          )}
        </section>
      ) : (
        <>
          <div className="measure-rows">
            <ul>
              {day.values.map((v) => (
                <Row key={v.metric.id} measured={v} open={v.metric.id === view.open} onToggle={() => onView({ ...view, open: v.metric.id === view.open ? undefined : v.metric.id })} />
              ))}
            </ul>
            {day.missing.length > 0 && <p>{T.measure.notMeasured(day.missing.map((m) => m.name.toLowerCase()).join(', '))}</p>}
          </div>
          {day.since && <p className="since">{day.since === 'different' ? T.measure.changeSinceStart : T.measure.changeSince(longDay(day.since))}</p>}
        </>
      )}
    </>
  );
}

function Row({ measured: { metric, value, points, change }, open, onToggle }: { measured: MeasuredValue; open: boolean; onToggle: () => void }) {
  const size = change === null ? '' : formatNumber(Math.abs(change));
  const words = change === null ? T.measure.first : change === 0 ? T.measure.same : change < 0 ? T.measure.less(size) : T.measure.more(size);
  return (
    <li className={open ? 'open' : undefined}>
      <button aria-expanded={open} aria-label={`${metric.name}, ${withUnit(value, metric)}, ${words}`} onClick={onToggle}>
        <span className="name">{metric.name}</span>
        <b>
          {formatNumber(value)}
          <span>{metric.unit}</span>
        </b>
        <span className="change">{change === null ? T.measure.firstShort : change === 0 ? '0' : `${change < 0 ? '↓' : '↑'} ${size}`}</span>
        <ChevronIcon />
      </button>
      {open &&
        (points.length > 1 ? (
          // Another day: the line draws itself again.
          <MeasureChart
            key={points.at(-1)!.date}
            points={points}
            unit={metric.unit}
            label={T.measure.chart(metric.name.toLowerCase(), longDay(points[0]!.date), words)}
          />
        ) : (
          <p className="one-point">{T.measure.chartAfterTwo}</p>
        ))}
    </li>
  );
}
