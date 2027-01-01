import { useLayoutEffect, useState } from 'react';
import { deletePastGoal, formatNumber, usePastGoals, type PastGoal } from '../../../core';
import { TargetRings } from '../../charts/Target';
import { BackLink } from '../../components';
import { dateOf, SHORT_DATE } from '../../format';
import { SwipeCards } from '../../SwipeCards';
import { GoalCard } from '../progress/GoalProgress';
import { RemoveFromDay } from '../RemoveFromDay';
import { ArchivedPage, Facts, whole } from './ArchivedPages';
import { withUnit } from './GoalWindows';

const day = (date: string) => SHORT_DATE.format(dateOf(date));
const stateOf = ({ goal }: PastGoal) => (goal.reached ? 'Zrealizowany' : 'Zakończony');

/** All ended goals, the latest first. A tap opens the page of a goal, with its chart; there it can be deleted. */
export function GoalArchivePage({ onBack }: { onBack: () => void }) {
  const goals = usePastGoals();
  const [openId, setOpenId] = useState<string | null>(null);
  // Kept here, to be the same after coming back from a goal.
  const [card, setCard] = useState(0);
  useLayoutEffect(() => window.scrollTo(0, 0), [openId]);
  if (!goals) return null;

  const open = goals.find((g) => g.id === openId);
  if (open) return <ArchivedGoal past={open} onBack={() => setOpenId(null)} />;
  return (
    <>
      <BackLink onClick={onBack} label="Ustawienia" />
      <div className="archive goal-archive" data-fit>
        {goals.length === 0 ? (
          <div className="none">
            <h2>Archiwum jest puste</h2>
            Tu trafiają zakończone cele.
          </div>
        ) : (
          <SwipeCards
            className="list surface-list link-list"
            items={goals}
            least={2}
            card={card}
            onCard={setCard}
            row={(past) => <GoalRow key={past.id} past={past} onOpen={() => setOpenId(past.id)} />}
          />
        )}
      </div>
    </>
  );
}

/** The target, with an arrow when it was reached, what was measured, from what to what, and the day it ended. */
function GoalRow({ past, onOpen }: { past: PastGoal; onOpen: () => void }) {
  const { metric, goal, view } = past;
  const way = view.now === null ? 'bez pomiarów' : `${formatNumber(view.start)} → ${withUnit(view.now, metric)}`;
  return (
    <li className="tap-row">
      <button data-level={view.level} onClick={onOpen}>
        <svg className="goal-mark" viewBox="-22 -22 44 44" role="img" aria-label={stateOf(past)}>
          <TargetRings hit={goal.reached} />
        </svg>
        <span className="activity-name">
          {metric.name}
          <span className="muted small">
            {way}, {day(goal.finishedOn)}
          </span>
        </span>
        <span className="chevron" aria-hidden="true">
          ›
        </span>
      </button>
    </li>
  );
}

function ArchivedGoal({ past, onBack }: { past: PastGoal; onBack: () => void }) {
  const { id, metric, goal, view } = past;
  const fact = (value: number | null, date: string | null) => whole([value === null ? 'bez pomiarów' : withUnit(value, metric), date && day(date)].filter(Boolean).join(' · '));
  return (
    <ArchivedPage
      title={metric.name}
      back="Archiwum celów"
      loaded
      remove={() => deletePastGoal(id)}
      question={({ onDelete, onClose }) => (
        <RemoveFromDay title="Usunąć cel?" onRemove={onDelete} onClose={onClose}>
          <span className="main-text">Cel i&nbsp;jego wykres znikną. Pomiary zostaną.</span>
          <strong>Tej operacji nie da się cofnąć!</strong>
        </RemoveFromDay>
      )}
      onBack={onBack}
    >
      <GoalCard metric={metric} view={view} ended={stateOf(past)} named={false} />
      <Facts
        rows={[
          ['Start', fact(view.start, goal.startDate)],
          ['Cel', fact(view.target, goal.endDate)],
          ['Koniec', fact(view.now, goal.finishedOn)],
        ]}
      />
    </ArchivedPage>
  );
}
