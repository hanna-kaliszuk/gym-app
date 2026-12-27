import { useState } from 'react';
import { useActivities, type Activity } from '../../../core';
import { formatWeekdays } from '../../format';
import { StatusCard } from '../../components';
import { SwipeRow } from '../../SwipeRow';
import { ActivityForm, DeleteActivity, useDeleteActivity } from '../ActivityWindows';

/** Activities to tick off (spec §9): no timer, editable, user's own can be added. */
export function ActivitiesEditor() {
  const activities = useActivities();
  const [editing, setEditing] = useState<Activity | 'new' | null>(null);
  const [asking, setAsking] = useState<Activity | null>(null);
  const { leaving, remove, error } = useDeleteActivity();
  if (!activities) return null;

  return (
    <>
      {activities.length === 0 ? (
        <StatusCard title="Brak aktywności">Dodaj nową aktywność, aby zobaczyć listę.</StatusCard>
      ) : (
        <ul className="list surface-list">
          {activities.map((a) => (
            <SwipeRow key={a.id} leaving={a.id === leaving} onSwipe={() => setAsking(a)}>
              <button onClick={() => setEditing(a)}>
                <span className="activity-name">
                  {a.name}
                  <span className="muted small">{formatWeekdays(a.weekdays)}</span>
                </span>
                {a.durationMin ? <span className="activity-time"> {a.durationMin} min</span> : null}
              </button>
            </SwipeRow>
          ))}
        </ul>
      )}
      {error}
      <button className="btn raised" onClick={() => setEditing('new')}>
        + Dodaj aktywność
      </button>
      <p className="muted page-note">Dodane aktywności będą do odhaczenia na ekranie „Dziś” w wybrane dni tygodnia.</p>
      {editing === 'new' && <ActivityForm onClose={() => setEditing(null)} />}
      {editing && editing !== 'new' && (
        <ActivityForm
          activity={editing}
          onDelete={() => {
            setEditing(null);
            remove(editing);
          }}
          onClose={() => setEditing(null)}
        />
      )}
      {asking && (
        <DeleteActivity
          activity={asking}
          onDelete={() => {
            setAsking(null);
            remove(asking);
          }}
          onClose={() => setAsking(null)}
        />
      )}
    </>
  );
}
