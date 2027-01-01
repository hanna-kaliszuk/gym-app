import { useState } from 'react';
import { addPhotos, dateKey, errorText, photoBefore, type Photo, type PhotoCrop, type PhotoPose, type Picture } from '../../../core';
import { CameraIcon, CrossIcon, Dialog, TextField } from '../../components';
import { LeaveUnsaved } from '../RemoveFromDay';
import { CropWindow } from './CropWindow';
import { FramedPhoto } from './PhotoImage';
import { POSES } from './photoTexts';
import { usePicture } from './usePicture';
import { T } from '../../texts';

type Chosen = { picture: Picture; crop?: PhotoCrop };

/** Up to three photos of one day, a field for each pose. A chosen picture is cropped at once. */
export function AddPhotosWindow({ photos, onSaved, onClose }: { photos: Photo[]; onSaved?: (poses: PhotoPose[]) => void; onClose: () => void }) {
  const [date, setDate] = useState(() => dateKey(new Date()));
  const [chosen, setChosen] = useState<Partial<Record<PhotoPose, Chosen>>>({});
  const [cropping, setCropping] = useState<(Chosen & { pose: PhotoPose }) | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const picture = usePicture(setError);
  const busy = saving || picture.loading;

  const poses = POSES.map((p) => p.value).filter((pose) => chosen[pose]);
  const cancel = () => (poses.length > 0 ? setLeaving(true) : onClose());

  const save = async () => {
    if (busy) return;
    setSaving(true);
    try {
      await addPhotos(
        date,
        poses.map((pose) => ({ pose, ...chosen[pose]! })),
      );
      onSaved?.(poses);
      onClose();
    } catch (e) {
      setError(errorText(e, T.common.notSaved));
      setSaving(false);
    }
  };

  const title = T.photo.add;
  return (
    <Dialog label={title} className="window photo" tapOutside={false} onClose={cancel}>
      <h2>{title}</h2>
      <TextField
        label={T.common.date}
        type="date"
        max={dateKey(new Date())}
        value={date}
        onChange={(e) => {
          setError('');
          setDate(e.target.value);
        }}
      />
      <div className="photo-fields">
        {POSES.map(({ value: pose, label }) => {
          const photo = chosen[pose];
          return (
            <div key={pose}>
              <span aria-hidden="true">{label}</span>
              <button
                className={photo ? 'filled' : undefined}
                aria-label={photo ? T.photo.cropOf(label) : T.photo.addTo(label)}
                disabled={busy}
                onClick={() => (photo ? setCropping({ pose, ...photo }) : picture.choose((chosen) => setCropping({ pose, picture: chosen })))}
              >
                {photo ? <FramedPhoto {...photo} /> : <CameraIcon />}
              </button>
              {photo && (
                <button className="take-out" aria-label={T.photo.takeOut(label)} onClick={() => setChosen({ ...chosen, [pose]: undefined })}>
                  <span>
                    <CrossIcon />
                  </span>
                </button>
              )}
            </div>
          );
        })}
      </div>
      {picture.input}
      {error ? (
        <p className="error hint" role="alert">
          {error}
        </p>
      ) : (
        <p className="muted hint" role="status">
          {picture.loading ? T.photo.loading : T.photo.emptyNotSaved}
        </p>
      )}
      <div className="row even">
        <button className="btn secondary cancel" onClick={cancel}>
          {T.common.cancel}
        </button>
        <button className="btn" disabled={busy || poses.length === 0} onClick={() => void save()}>
          {T.common.save}
        </button>
      </div>
      {cropping && (
        <CropWindow
          picture={cropping.picture}
          crop={cropping.crop}
          before={photoBefore(photos, cropping.pose, date)}
          onDone={(crop) => {
            setChosen({ ...chosen, [cropping.pose]: { picture: cropping.picture, crop } });
            setCropping(null);
          }}
          onClose={() => setCropping(null)}
        />
      )}
      {leaving && (
        <LeaveUnsaved onLeave={onClose} onClose={() => setLeaving(false)}>
          {T.photo.chosenLost}
        </LeaveUnsaved>
      )}
    </Dialog>
  );
}
