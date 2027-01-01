import { useState, type ReactNode } from 'react';
import { errorText, resetQueue, type QueueState } from '../../../core';
import { Dialog, TickWindow } from '../../components';
import { dayFromNow, planTitle } from '../../format';
import { WindowHead } from '../plan/PlanWindows';
import { FROM_DAY } from '../RemoveFromDay';
import { T } from '../../texts';

/** „Wyzeruj kolejkę”: a question that names what will be next, or why there is nothing to reset. */
export function ResetQueue({ state: live, onDone, onClose }: { state: QueueState; onDone: () => void; onClose: () => void }) {
  // What was confirmed stays in view until the window closes, also when the new queue is saved already.
  const [confirmed, setConfirmed] = useState<QueueState | null>(null);
  const [error, setError] = useState('');
  const { next, afterReset, agrees, inWorkout } = confirmed ?? live;

  async function reset() {
    if (confirmed) return;
    setConfirmed(live);
    setError('');
    try {
      await resetQueue();
      onDone();
    } catch (e) {
      setConfirmed(null);
      setError(errorText(e, T.queue.notReset));
    }
  }

  if (!next || !afterReset)
    return (
      <Info title={T.queue.none} onClose={onClose}>
        {T.queue.setDays}
      </Info>
    );
  if (inWorkout !== null)
    return (
      <Info title={T.queue.finishFirst} onClose={onClose}>
        {T.queue.inWorkout(planTitle(inWorkout))}
      </Info>
    );
  const day = dayFromNow(afterReset.daysAway, afterReset.weekday);
  if (agrees)
    return (
      <TickWindow title={T.queue.agrees} onClose={onClose}>
        {T.queue.nextOn(planTitle(afterReset.planName), day)}
      </TickWindow>
    );

  const title = T.queue.ask;
  return (
    <Dialog label={title} className="window" role="alertdialog" onClose={onClose}>
      <h2>{title}</h2>
      <dl className="queue-turns">
        <Turn label={T.queue.nextNow} day={FROM_DAY[next.weekday]} name={next.planName} />
        <Turn label={T.queue.after} day={day} name={afterReset.planName} />
      </dl>
      <p className="muted queue-text">
        {T.queue.restStays}
        <br />
        <strong>{T.common.noUndo}</strong>
      </p>
      {error && (
        <p className="error small queue-text" role="alert">
          {error}
        </p>
      )}
      <div className="row even">
        <button className="btn raised cancel" onClick={onClose}>
          {T.common.cancel}
        </button>
        <button className="btn" onClick={() => void reset()}>
          {T.queue.confirm}
        </button>
      </div>
    </Dialog>
  );
}

function Turn({ label, day, name }: { label: string; day: string; name: string }) {
  return (
    <div>
      <dt>
        <span>{label}</span> <span>{day}</span>
      </dt>
      <dd>{planTitle(name)}</dd>
    </div>
  );
}

function Info({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Dialog label={title} className="window" onClose={onClose}>
      <WindowHead title={title} onClose={onClose} />
      <p className="muted queue-text">{children}</p>
    </Dialog>
  );
}
