import { useState } from 'react';
import { chooseGoalMetric, dateKey, deleteGoal, finishGoal, useBody, useBodyGoal, type Measurement } from '../../../core';
import { dateOf, SHORT_DATE } from '../../format';
import { RemoveFromDay } from '../RemoveFromDay';
import { ChooseMetric } from './ChooseMetric';
import { FinishGoal, GoalDateWindow, GoalValueWindow, withUnit } from './GoalWindows';
import { SettingRow } from './SettingRow';

type Open = { kind: 'metric' } | { kind: 'start' | 'target'; proposed?: Measurement } | { kind: 'startDate' | 'endDate' } | { kind: 'change'; metricId: string } | { kind: 'finish' | 'delete' };

const day = (date: string | null) => (date ? SHORT_DATE.format(dateOf(date)) : 'bez daty');

/** The one goal of the body: what is measured, from what and to what. Each row opens its own window. */
export function GoalTab() {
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
  const close = () => setOpen(null);

  const run = (action: Promise<void>) => {
    close();
    action.then(
      () => setFailed(false),
      () => setFailed(true),
    );
  };

  const choose = (metricId: string) => {
    const lost = settings && (settings.target !== null || settings.startDate !== null || settings.endDate !== null);
    if (lost && metricId !== settings.metricId) setOpen({ kind: 'change', metricId });
    else run(chooseGoalMetric(metricId));
  };

  return (
    <div role="tabpanel" aria-label="Cel">
      <section className="setting-card goal-rows" aria-label="Twój cel">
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
      </section>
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
              <span className="main-text">Cel „{goal.metric.name}” zniknie razem z&nbsp;wykresem i&nbsp;datami. Pomiary zostaną.</span>
              Chcesz zachować wykres? Najpierw zakończ ten cel.
            </>
          ) : (
            <span className="main-text">Cel „{goal.metric.name}” zniknie. Pomiary zostaną.</span>
          )}
        </RemoveFromDay>
      )}
    </div>
  );
}
