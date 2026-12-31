import { useState } from 'react';
import { formatNumber, measuredDay, plural, useBodyReminders, useMeasurements, type MeasuredValue, type MeasurementsData, type ReminderState } from '../../../core';
import { MeasureChart } from '../../charts/MeasureChart';
import { CalendarIcon, ChevronIcon, PencilIcon, RulerIcon } from '../../components';
import { DAY_MONTH, dateOf, dayOf } from '../../format';
import { withUnit } from '../settings/GoalWindows';
import { MeasureCalendar } from './MeasureCalendar';
import { MeasureWindow } from './MeasureWindow';

/** What „Pomiary” shows; kept by the screen, so that coming back from a photo shows the same. */
export interface MeasurementsView {
  /** Without it the last day with measurements. */
  date?: string;
  /** The measurement with its chart open; null = none, without it the waist. */
  open?: string | null;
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
  const before = days.filter((d) => date !== undefined && d < date).at(-1);

  // The windows stay in one place: the first measurement saved changes what is behind them.
  return (
    <>
      <div className="measurements">
        {date === undefined || days.length === 0 ? <None onAdd={() => setWindow('add')} /> : <Day date={date} data={data} reminder={reminder} view={view} onView={onView} onOpen={setWindow} />}
      </div>
      {window === 'add' && <MeasureWindow onSaved={show} onClose={close} />}
      {window === 'edit' && date && <MeasureWindow date={date} onSaved={show} onDeleted={() => show(before)} onClose={close} />}
      {window === 'calendar' && date && (
        <MeasureCalendar
          days={days}
          date={date}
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
      <h2>Nie masz jeszcze pomiarów</h2>
      <p>Tu zobaczysz, jak się zmieniają.</p>
      <button className="btn action" onClick={onAdd}>
        Dodaj pierwszy pomiar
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
  const near = days.filter((d) => d < date).at(-1) ?? days.find((d) => d > date);
  const wanted = view.open === undefined ? 'waist' : view.open;
  // Not measured on this day: the first one instead, so that there is a chart.
  const open = wanted === null || day.values.some((v) => v.metric.id === wanted) ? wanted : day.values[0]?.metric.id;

  return (
    <>
      <section className="measure-add" aria-label="Dodawanie pomiarów">
        <NextTime reminder={reminder} />
        <button className="btn action" onClick={() => onOpen('add')}>
          <RulerIcon />
          Dodaj pomiary
        </button>
      </section>
      <div className="measure-day">
        <h2>{longDay(date)}</h2>
        <button aria-label="Zmień pomiary z tego dnia" onClick={() => onOpen('edit')}>
          <PencilIcon />
        </button>
        <button className="choose-day" aria-label="Wybierz dzień" onClick={() => onOpen('calendar')}>
          <CalendarIcon />
        </button>
      </div>
      {day.values.length === 0 ? (
        <section className="measure-none">
          <h2>Brak pomiarów</h2>
          <p>Tego dnia nic nie zostało zapisane.</p>
          {near && (
            <button className="btn raised" onClick={() => onView({ ...view, date: near })}>
              Pokaż {longDay(near)}
            </button>
          )}
        </section>
      ) : (
        <>
          <div className="measure-rows">
            <ul>
              {day.values.map((v) => (
                <Row key={v.metric.id} measured={v} open={v.metric.id === open} onToggle={() => onView({ ...view, open: v.metric.id === open ? null : v.metric.id })} />
              ))}
            </ul>
            {day.missing.length > 0 && <p>Nie zmierzone: {day.missing.map((m) => m.name.toLowerCase()).join(', ')}</p>}
          </div>
          {day.since && <p className="since">Zmiana od {day.since === 'different' ? 'początku wykresu' : longDay(day.since)}</p>}
        </>
      )}
    </>
  );
}

/** Nothing when the reminder is turned off. */
function NextTime({ reminder: { next, daysLeft, due } }: { reminder: ReminderState }) {
  if (next === null || daysLeft === null) return null;
  if (!due)
    return (
      <p>
        Następny pomiar <b>{DAY_MONTH.format(dateOf(next))}</b>
      </p>
    );
  return (
    <p>
      <b>Pora na pomiary</b> {daysLeft < 0 ? `od ${-daysLeft} ${plural(-daysLeft, 'dnia', 'dni', 'dni')}` : 'dziś'}
    </p>
  );
}

function Row({ measured: { metric, value, points, change }, open, onToggle }: { measured: MeasuredValue; open: boolean; onToggle: () => void }) {
  const size = change === null ? '' : formatNumber(Math.abs(change));
  const words = change === null ? 'pierwszy pomiar' : change === 0 ? 'bez zmiany' : `${change < 0 ? 'mniej' : 'więcej'} o ${size}`;
  return (
    <li className={open ? 'open' : undefined}>
      <button aria-expanded={open} aria-label={`${metric.name}, ${withUnit(value, metric)}, ${words}`} onClick={onToggle}>
        <span className="name">{metric.name}</span>
        <b>
          {formatNumber(value)}
          <span>{metric.unit}</span>
        </b>
        <span className="change">{change === null ? 'pierwszy' : change === 0 ? '0' : `${change < 0 ? '↓' : '↑'} ${size}`}</span>
        <ChevronIcon />
      </button>
      {open &&
        (points.length > 1 ? (
          // Another day: the line draws itself again.
          <MeasureChart
            key={points.at(-1)!.date}
            points={points}
            unit={metric.unit}
            label={`Wykres: ${metric.name.toLowerCase()}, od ${longDay(points[0]!.date)}, zmiana: ${words}. Dotknij, aby zobaczyć pomiar.`}
          />
        ) : (
          <p className="one-point">Wykres pojawi się po dwóch pomiarach.</p>
        ))}
    </li>
  );
}
