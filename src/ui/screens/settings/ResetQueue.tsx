import { useState, type ReactNode } from 'react';
import { resetQueue, type QueueState } from '../../../core';
import { Dialog, TickWindow } from '../../components';
import { dayFromNow, planTitle } from '../../format';
import { WindowHead } from '../plan/PlanWindows';
import { FROM_DAY } from '../RemoveFromDay';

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
      setError(e instanceof Error ? e.message : 'Nie udało się wyzerować kolejki');
    }
  }

  if (!next || !afterReset)
    return (
      <Info title="Nie ma jeszcze kolejki" onClose={onClose}>
        Żaden plan nie ma dnia. Dni ustawisz w{'\u00a0'}zakładce Plany.
      </Info>
    );
  if (inWorkout !== null)
    return (
      <Info title="Najpierw zakończ trening" onClose={onClose}>
        {`Trwa ${planTitle(inWorkout)}. Kolejkę wyzerujesz po\u00a0nim.`}
      </Info>
    );
  const day = dayFromNow(afterReset.daysAway, afterReset.weekday);
  if (agrees)
    return (
      <TickWindow title={'Kolejka zgadza\u00a0się z\u00a0kalendarzem'} onClose={onClose}>
        {`Następny: ${planTitle(afterReset.planName)}, ${day}`}
      </TickWindow>
    );

  const title = 'Wyzerować kolejkę?';
  return (
    <Dialog label={title} className="window" role="alertdialog" onClose={onClose}>
      <h2>{title}</h2>
      <dl className="queue-turns">
        <Turn label="Teraz następny" day={FROM_DAY[next.weekday]} name={next.planName} />
        <Turn label="Po wyzerowaniu" day={day} name={afterReset.planName} />
      </dl>
      <p className="muted queue-text">
        Plany i{'\u00a0'}historia zostają bez zmian.
        <br />
        <strong>Tej operacji nie da się cofnąć!</strong>
      </p>
      {error && (
        <p className="error small queue-text" role="alert">
          {error}
        </p>
      )}
      <div className="row even">
        <button className="btn raised cancel" onClick={onClose}>
          Anuluj
        </button>
        <button className="btn" onClick={() => void reset()}>
          Wyzeruj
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
