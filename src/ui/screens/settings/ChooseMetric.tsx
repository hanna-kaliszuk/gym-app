import { useState, type CSSProperties } from 'react';
import { formatNumber, type useBody } from '../../../core';
import { CheckIcon, CrossIcon, Dialog } from '../../components';
import { SwipeCards } from '../../SwipeCards';
import { RoundButton } from '../DayHistory';
import { T } from '../../texts';

/** Rows on a card. */
const ROWS = 5;

/** What the goal is about, each with its last value. A tap chooses and closes the window. */
export function ChooseMetric({
  body: { metrics, withValues },
  chosenId,
  onChoose,
  onClose,
}: {
  body: NonNullable<ReturnType<typeof useBody>>;
  chosenId?: string;
  onChoose: (metricId: string) => void;
  onClose: () => void;
}) {
  // Opens on the card with the chosen one.
  const [card, setCard] = useState(() => Math.max(0, Math.floor(metrics.findIndex((m) => m.id === chosenId) / ROWS)));
  const title = T.goal.chooseMetric;
  return (
    <Dialog label={title} className="window workouts" onClose={onClose}>
      <div className="workouts-title">
        <h2>{title}</h2>
        <RoundButton label={T.common.close} onClick={onClose}>
          <CrossIcon />
        </RoundButton>
      </div>
      <div className={`choose-list ${metrics.length > ROWS ? 'dotted' : ''}`} style={{ '--rows': Math.min(ROWS, metrics.length) } as CSSProperties} role="radiogroup" aria-label={T.goal.metric}>
        <SwipeCards
          className="workout-rows"
          items={metrics}
          fixed={ROWS}
          card={card}
          onCard={setCard}
          row={(m) => {
            const latest = withValues.find((x) => x.metric.id === m.id)?.latest;
            return (
              <li key={m.id} role="none">
                <button role="radio" aria-checked={m.id === chosenId} onClick={() => onChoose(m.id)}>
                  <b className="metric-name">{m.name}</b>
                  <span className="muted small">{latest ? `${formatNumber(latest.value)} ${m.unit}` : T.goal.metricEmpty}</span>
                  {m.id === chosenId && (
                    <span className="chosen-mark" aria-hidden="true">
                      <CheckIcon />
                    </span>
                  )}
                </button>
              </li>
            );
          }}
        />
      </div>
    </Dialog>
  );
}
