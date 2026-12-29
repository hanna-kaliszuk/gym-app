import { useRef, useState } from 'react';
import { useRoom } from '../../hooks';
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
  const page = useRef<HTMLDivElement>(null);
  const room = useRoom(page);
  return (
    <div className="goal-page" ref={page}>
      <div className="kinds" role="tablist" aria-label="Cel i przypomnienia">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={t.id === tab} onClick={() => setTab(t.id)}>
            {t.name}
          </button>
        ))}
      </div>
      {tab === 'goal' ? <GoalTab room={room} /> : <BodyRemindersTab />}
    </div>
  );
}
