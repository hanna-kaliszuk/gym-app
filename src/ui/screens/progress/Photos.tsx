import { useState } from 'react';
import {
  choosePhotoDay,
  photoPair,
  useBodyReminders,
  usePhotos,
  type ChosenPair,
  type PairSide,
  type Photo,
  type PhotoPair,
  type PhotoPose,
  type ReminderState,
} from '../../../core';
import { CameraIcon, ChevronIcon, Choice } from '../../components';
import { dateOf, LONG_DATE, SHORT_DATE } from '../../format';
import { AddPhotosWindow } from './AddPhotosWindow';
import { DayCalendar } from './DayCalendar';
import { NextTime } from './NextTime';
import { FramedPhoto } from './PhotoImage';
import { PhotoWindow } from './PhotoWindow';
import { FROM_POSE, poseLabel, POSES } from './photoTexts';

/** What „Zdjęcia” shows; kept by the screen, so that coming back to the tab shows the same. */
export interface PhotosView {
  pose: PhotoPose;
  /** Without it the latest photo and the one from about 3 months before. */
  chosen: ChosenPair | null;
}

/** Postępy › „Zdjęcia”: two photos of one pose next to each other. */
export function Photos({ view: { pose, chosen }, onView }: { view: PhotosView; onView: (view: PhotosView) => void }) {
  const photos = usePhotos();
  const reminder = useBodyReminders()?.photos;
  const [window, setWindow] = useState<'add' | PairSide | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  if (!photos || !reminder) return null;
  const pair = photoPair(photos, pose, chosen);
  const open = photos.find((p) => p.id === openId);
  const inCalendar = window === 'left' || window === 'right' ? pair[window] : null;
  const close = () => setWindow(null);

  // The windows stay in one place: the first photo saved changes what is behind them.
  return (
    <>
      <div className="photos">
        {photos.length === 0 ? (
          <None onAdd={() => setWindow('add')} />
        ) : (
          <>
            <div className="photos-head">
              <h2>Porównanie</h2>
              <Choice label="Ujęcie" options={POSES} value={pose} onChange={(next) => onView({ pose: next, chosen: null })} />
            </div>
            <Pair pair={pair} pose={pose} onChoose={(next) => onView({ pose, chosen: next })} onOpen={setOpenId} onCalendar={setWindow} onAdd={() => setWindow('add')} />
            <Add reminder={reminder} onAdd={() => setWindow('add')} />
          </>
        )}
      </div>
      {window === 'add' && (
        <AddPhotosWindow photos={photos} onSaved={(added) => onView({ pose: added.includes(pose) ? pose : added[0]!, chosen: null })} onClose={close} />
      )}
      {open && <PhotoWindow photo={open} photos={photos} onClose={() => setOpenId(null)} />}
      {inCalendar && (
        <DayCalendar
          days={pair.photos.map((p) => p.date)}
          date={inCalendar.date}
          mark="zdjęcie"
          legend={'dni ze\u00a0zdjęciami'}
          only
          onChoose={(date) => {
            const next = choosePhotoDay(pair, window as PairSide, date);
            if (next) onView({ pose, chosen: next });
            close();
          }}
          onClose={close}
        />
      )}
    </>
  );
}

function None({ onAdd }: { onAdd: () => void }) {
  return (
    <section className="measure-none">
      <CameraIcon />
      <h2>Nie masz jeszcze zdjęć</h2>
      <p>Zostają tylko w&nbsp;tym telefonie.</p>
      <button className="btn action" onClick={onAdd}>
        <CameraIcon />
        Dodaj pierwsze zdjęcia
      </button>
    </section>
  );
}

function Add({ reminder, onAdd }: { reminder: ReminderState; onAdd: () => void }) {
  return (
    <section className="measure-add" aria-label="Dodawanie zdjęć">
      <NextTime next="Następne zdjęcia" due="Pora na zdjęcia" reminder={reminder} />
      <button className="btn action" onClick={onAdd}>
        <CameraIcon />
        Dodaj zdjęcia
      </button>
    </section>
  );
}

function Pair({
  pair,
  pose,
  onChoose,
  onOpen,
  onCalendar,
  onAdd,
}: {
  pair: PhotoPair<Photo>;
  pose: PhotoPose;
  onChoose: (chosen: ChosenPair) => void;
  onOpen: (photoId: string) => void;
  onCalendar: (side: PairSide) => void;
  /** A tap on the place of a missing photo. */
  onAdd: () => void;
}) {
  const { left, right, steps } = pair;
  if (!left)
    return (
      <div className="photo-pair">
        <button className="no-photo wide" onClick={onAdd}>
          <CameraIcon />
          <b>Brak zdjęć {FROM_POSE[pose]}</b>
          <span>Możesz je dodać razem z&nbsp;następnymi.</span>
        </button>
      </div>
    );
  const side = (which: PairSide, photo: Photo) => (
    <Side
      name={which === 'left' ? 'Wcześniej' : 'Później'}
      photo={photo}
      steps={right ? steps[which] : null}
      onChoose={onChoose}
      onOpen={() => onOpen(photo.id)}
      onCalendar={() => onCalendar(which)}
    />
  );
  return (
    <div className="photo-pair">
      {side('left', left)}
      {right ? (
        side('right', right)
      ) : (
        <button className="no-photo" onClick={onAdd}>
          <CameraIcon />
          <span>Tu pojawi się następne zdjęcie</span>
        </button>
      )}
    </div>
  );
}

/** `steps` null = the only photo of its pose: its date alone. */
function Side({
  name,
  photo,
  steps,
  onChoose,
  onOpen,
  onCalendar,
}: {
  name: string;
  photo: Photo;
  steps: PhotoPair<Photo>['steps'][PairSide] | null;
  onChoose: (chosen: ChosenPair) => void;
  onOpen: () => void;
  onCalendar: () => void;
}) {
  const day = dateOf(photo.date);
  const date = SHORT_DATE.format(day);
  const arrow = (label: string, to: ChosenPair | null, back: boolean) => (
    <button className="step" aria-label={label} disabled={!to} onClick={() => to && onChoose(to)}>
      <ChevronIcon back={back} />
    </button>
  );
  return (
    <div role="group" aria-label={name}>
      <button className="photo-btn" aria-label={`Otwórz zdjęcie: ${poseLabel(photo.pose).toLowerCase()}, ${LONG_DATE.format(day)}`} onClick={onOpen}>
        <FramedPhoto picture={photo} crop={photo.crop} />
      </button>
      <div className="photo-day">
        {steps ? (
          <>
            {arrow('Wcześniejsze zdjęcie', steps.earlier, true)}
            <button aria-label={`${date}, wybierz dzień`} onClick={onCalendar}>
              {date}
            </button>
            {arrow('Późniejsze zdjęcie', steps.later, false)}
          </>
        ) : (
          <span>{date}</span>
        )}
      </div>
    </div>
  );
}
