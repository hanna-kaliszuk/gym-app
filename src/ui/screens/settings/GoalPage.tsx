import { useRef, useState, type CSSProperties } from 'react';
import { chooseGoalMetric, dateKey, deleteGoal, finishGoal, saveBodyMonths, useBody, useBodyGoal, type Measurement } from '../../../core';
import { Choice } from '../../components';
import { useRoom } from '../../hooks';
import { dateOf, monthOptions, SHORT_DATE } from '../../format';
import { RemoveFromDay } from '../RemoveFromDay';
import { ChooseMetric } from './ChooseMetric';
import { FinishGoal, GoalDateWindow, GoalValueWindow, withUnit } from './GoalWindows';
import { SettingRow } from './SettingRow';

type Open = { kind: 'metric' } | { kind: 'start' | 'target'; proposed?: Measurement } | { kind: 'startDate' | 'endDate' } | { kind: 'change'; metricId: string } | { kind: 'finish' | 'delete' };

const day = (date: string | null) => (date ? SHORT_DATE.format(dateOf(date)) : 'bez daty');

/** Height of what is on the page besides the rows, with the gaps. */
const CARD_EDGES = 12;
const FIRST_STEP = 42;
const BOTTOM = 12 + 16;
const BUTTONS = BOTTOM + 52;
const PERIOD_CARD = 184;

/** All on one screen: rows up to 56 px; where the card with the period does not fit, it is one more row. */
function layout(room: number, { goal, step, period }: { goal: boolean; step: boolean; period: boolean }): { row: number; periodCard: boolean } {
  const left = room - CARD_EDGES - (step ? FIRST_STEP : 0) - (goal ? BUTTONS : BOTTOM);
  const withCard = Math.floor((left - PERIOD_CARD) / 5);
  const periodCard = period && withCard >= 48;
  const row = periodCard ? withCard : Math.floor(left / (period ? 6 : 5));
  return { row: Math.max(44, Math.min(56, row)), periodCard };
}

/** The one goal of the body: what is measured, from what and to what. Each row opens its own window. */
export function GoalPage() {
  const page = useRef<HTMLDivElement>(null);
  const room = useRoom(page);
  // There from the start, to be measured.
  return (
    <div className="goal-page" ref={page}>
      {room !== null && <GoalRows room={room} />}
    </div>
  );
}

function GoalRows({ room }: { room: number }) {
  const body = useBody();
  const data = useBodyGoal();
  const [open, setOpen] = useState<Open | null>(null);
  const [failed, setFailed] = useState(false);
  if (!body || !data) return null;

  const { goal } = data;
  const settings = goal?.settings;
  const series = body.withValues.find((x) => x.metric.id === goal?.metric.id)?.series ?? [];
  // Without its own, the first measurement that comes is the start.
  const start = settings?.start ?? series[0]?.value ?? null;
  // With a start date everything counts from it.
  const period = !settings?.startDate;
  const fit = layout(room, { goal: goal !== null, step: settings?.target == null, period });
  const close = () => setOpen(null);

  const run = (action: Promise<void>) => {
    close();
    action.then(
      () => setFailed(false),
      () => setFailed(true),
    );
  };

  // Two looks of one setting, saved at once.
  const periods = monthOptions([1, 3, 6, 12]);
  const savePeriod = (months: typeof data.months) => run(saveBodyMonths(months));

  const choose = (metricId: string) => {
    const lost = settings && (settings.target !== null || settings.startDate !== null || settings.endDate !== null);
    if (lost && metricId !== settings.metricId) setOpen({ kind: 'change', metricId });
    else run(chooseGoalMetric(metricId));
  };

  return (
    <>
      <section className="setting-card goal-rows" aria-label="Twój cel" style={{ '--row-h': `${fit.row}px` } as CSSProperties}>
        {!goal && <p className="muted">Zacznij od wybrania pomiaru.</p>}
        {settings && settings.target === null && <p className="muted">Teraz wpisz cel.</p>}
        <SettingRow name="Pomiar" value={goal?.metric.name ?? 'wybierz'} onClick={() => setOpen({ kind: 'metric' })} />
        {goal && settings ? (
          <>
            <SettingRow name="Start" value={start === null ? 'pierwszy pomiar' : withUnit(start, goal.metric)} quiet={start === null} onClick={() => setOpen({ kind: 'start' })} />
            <SettingRow name="Cel" value={settings.target === null ? 'wpisz' : withUnit(settings.target, goal.metric)} onClick={() => setOpen({ kind: 'target' })} />
            <SettingRow name="Data startu" value={day(settings.startDate)} quiet={!settings.startDate} onClick={() => setOpen({ kind: 'startDate' })} />
            <SettingRow
              name="Data celu"
              value={`${settings.endDate && settings.endDate < dateKey(new Date()) ? 'minęła ' : ''}${day(settings.endDate)}`}
              quiet={!settings.endDate}
              onClick={() => setOpen({ kind: 'endDate' })}
            />
          </>
        ) : (
          ['Start', 'Cel', 'Data startu', 'Data celu'].map((name) => <SettingRow key={name} name={name} value="–" />)
        )}
        {period && !fit.periodCard && (
          <SettingRow name="Wyświetlanie pomiarów" value={periods.find((p) => p.value === data.months)!.label}>
            <select aria-label="Wyświetlanie pomiarów" value={data.months} onChange={(e) => savePeriod(Number(e.target.value) as typeof data.months)}>
              {periods.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </SettingRow>
        )}
      </section>
      {period && fit.periodCard && (
        <section className="setting-card">
          <h2>Wyświetlanie pomiarów</h2>
          <p className="muted">Wybierz, z&nbsp;jakiego okresu dane mają być brane pod uwagę przy rysowaniu wykresu.</p>
          <Choice label="Wyświetlanie pomiarów" options={periods} value={data.months} onChange={savePeriod} />
        </section>
      )}
      {failed && (
        <p className="error" role="alert">
          Nie udało się zapisać. Spróbuj jeszcze raz.
        </p>
      )}
      {goal && (
        <div className="plan-end">
          <button className="btn flat" onClick={() => setOpen({ kind: 'delete' })}>
            Usuń cel
          </button>
          {/* Without a target there is nothing to end. */}
          {goal.view && (
            <button className="btn raised" onClick={() => setOpen({ kind: 'finish' })}>
              Zakończ cel
            </button>
          )}
        </div>
      )}
      {open?.kind === 'metric' && <ChooseMetric body={body} chosenId={goal?.metric.id} onChoose={choose} onClose={close} />}
      {goal && settings && (open?.kind === 'start' || open?.kind === 'target') && (
        <GoalValueWindow what={open.kind} metric={goal.metric} start={start} target={settings.target} now={series.at(-1) ?? null} proposed={open.proposed} onClose={close} />
      )}
      {settings && (open?.kind === 'startDate' || open?.kind === 'endDate') && (
        <GoalDateWindow
          what={open.kind}
          date={settings[open.kind]}
          months={data.months}
          onStart={(proposed) => setOpen({ kind: 'start', proposed })}
          onClose={close}
        />
      )}
      {goal?.view && open?.kind === 'finish' && <FinishGoal metric={goal.metric} view={goal.view} onFinish={() => run(finishGoal())} onClose={close} />}
      {goal && open?.kind === 'delete' && (
        <RemoveFromDay title="Usunąć cel?" onRemove={() => run(deleteGoal())} onClose={close}>
          <span className="main-text">{goal.view ? 'Cel i\u00a0jego wykres znikną.' : 'Cel zniknie.'} Pomiary zostaną.</span>
          <strong>Tej operacji nie da się cofnąć!</strong>
        </RemoveFromDay>
      )}
      {goal && settings && open?.kind === 'change' && (
        <RemoveFromDay title="Zmienić pomiar?" confirm="Zmień" onRemove={() => run(chooseGoalMetric(open.metricId))} onClose={close}>
          {goal.view ? (
            <>
              <span className="main-text">Cel „{goal.metric.name}” zniknie razem z&nbsp;wykresem{(settings.startDate || settings.endDate) && <> i&nbsp;datami</>}. Pomiary zostaną.</span>
              Chcesz zachować wykres? Najpierw zakończ ten cel.
            </>
          ) : (
            <span className="main-text">Cel „{goal.metric.name}” zniknie. Pomiary zostaną.</span>
          )}
        </RemoveFromDay>
      )}
    </>
  );
}
