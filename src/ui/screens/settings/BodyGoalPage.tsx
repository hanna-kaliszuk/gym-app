import { useState } from 'react';
import { BodyRemindersTab } from './BodyRemindersTab';
import { GoalTab } from './GoalTab';

type Tab = 'goal' | 'reminders';

const TABS: { id: Tab; name: string }[] = [
  { id: 'goal', name: 'Cel' },
  { id: 'reminders', name: 'Przypomnienia' },
];

/** The goal of the body, and how often to measure and take photos. */
export function BodyGoalPage() {
  const [tab, setTab] = useState<Tab>('goal');
  return (
    <div className="goal-page">
      <div className="kinds" role="tablist" aria-label="Cel i przypomnienia">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={t.id === tab} onClick={() => setTab(t.id)}>
            {t.name}
          </button>
        ))}
      </div>
      {tab === 'goal' ? <GoalTab /> : <BodyRemindersTab />}
    </div>
  );
}
