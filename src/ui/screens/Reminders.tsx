import { useState, type CSSProperties, type ReactNode } from 'react';
import { reminderDelay, useBodyReminders, usePhotos, type ReminderState } from '../../core';
import { CameraIcon, PlusIcon, RulerIcon } from '../components';
import { sinceTerm } from '../format';
import { AddPhotosWindow } from './progress/AddPhotosWindow';
import { MeasureWindow } from './progress/MeasureWindow';
import { T } from '../texts';

/** The first thing on „Dziś” when it is time to measure or to take photos. A tap opens adding right there. */
export function Reminders() {
  const reminders = useBodyReminders();
  const [adding, setAdding] = useState<'measurements' | 'photos' | null>(null);
  const close = () => setAdding(null);
  if (!reminders) return null;
  const { measurements, photos } = reminders;

  // The windows stay in one place: once it is saved, the card behind them is gone.
  return (
    <>
      {(measurements.due || photos.due) && (
        <section className="reminders" aria-label={T.reminders.title}>
          <Reminder name={T.reminders.measurements} icon={<RulerIcon />} reminder={measurements} onAdd={() => setAdding('measurements')} />
          <Reminder name={T.reminders.photos} icon={<CameraIcon />} reminder={photos} onAdd={() => setAdding('photos')} />
        </section>
      )}
      {adding === 'measurements' && <MeasureWindow onClose={close} />}
      {adding === 'photos' && <AddPhotos onClose={close} />}
    </>
  );
}

/** Photos are large: read only when the window is open. */
function AddPhotos({ onClose }: { onClose: () => void }) {
  const photos = usePhotos();
  return photos ? <AddPhotosWindow photos={photos} onClose={onClose} /> : null;
}

function Reminder({ name, icon, reminder, onAdd }: { name: string; icon: ReactNode; reminder: ReminderState; onAdd: () => void }) {
  const delay = reminderDelay(reminder);
  if (!delay) return null;
  const { days, share } = delay;
  const late = share >= 0.5;
  // From --due to --overdue a step a day. The middle, where no text would be readable, is jumped over.
  const mix = late ? 78 + (share - 0.5) * 44 : share * 82;
  return (
    <button className={late ? 'late' : undefined} style={{ '--mix': `${mix.toFixed(1)}%` } as CSSProperties} onClick={onAdd}>
      <span className="reminder-icon">{icon}</span>
      <span className="reminder-text">
        <b>{name}</b> <span>{sinceTerm(days)}</span>
      </span>
      <PlusIcon />
    </button>
  );
}
