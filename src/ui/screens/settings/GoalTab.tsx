import { useState } from 'react';
import { chooseGoalMetric, useBody, useBodyGoal } from '../../../core';
import { RemoveFromDay } from '../RemoveFromDay';
import { ChooseMetric } from './ChooseMetric';
import { GoalValueWindow, withUnit } from './GoalWindows';
import { SettingRow } from './SettingRow';

type Open = { kind: 'metric' } | { kind: 'start' | 'target' } | { kind: 'change'; metricId: string };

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
          </>
        ) : (
          ['Start', 'Cel'].map((name) => <SettingRow key={name} name={name} value="–" />)
        )}
      </section>
      {failed && (
        <p className="error" role="alert">
          Nie udało się zapisać. Spróbuj jeszcze raz.
        </p>
      )}
      {open?.kind === 'metric' && <ChooseMetric body={body} chosenId={goal?.metric.id} onChoose={choose} onClose={close} />}
      {goal && settings && (open?.kind === 'start' || open?.kind === 'target') && (
        <GoalValueWindow what={open.kind} metric={goal.metric} start={start} target={settings.target} now={series.at(-1) ?? null} onClose={close} />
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
