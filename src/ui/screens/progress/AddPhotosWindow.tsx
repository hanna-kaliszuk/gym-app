import { useState } from 'react';
import { addPhotos, dateKey, photoBefore, type Photo, type PhotoCrop, type PhotoPose, type Picture } from '../../../core';
import { CameraIcon, CrossIcon, Dialog, TextField } from '../../components';
import { LeaveUnsaved } from '../RemoveFromDay';
import { CropWindow } from './CropWindow';
import { FramedPhoto } from './PhotoImage';
import { POSES } from './photoTexts';
import { usePicture } from './usePicture';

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
      setError(e instanceof Error ? e.message : 'Nie udało się zapisać');
      setSaving(false);
    }
  };

  const title = 'Dodaj zdjęcia';
  return (
    <Dialog label={title} className="window photo" tapOutside={false} onClose={cancel}>
      <h2>{title}</h2>
      <TextField
        label="Data"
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
                aria-label={photo ? `${label}: kadruj zdjęcie` : `${label}: dodaj zdjęcie`}
                disabled={busy}
                onClick={() => (photo ? setCropping({ pose, ...photo }) : picture.choose((chosen) => setCropping({ pose, picture: chosen })))}
              >
                {photo ? <FramedPhoto {...photo} /> : <CameraIcon />}
              </button>
              {photo && (
                <button className="take-out" aria-label={`${label}: usuń z pola`} onClick={() => setChosen({ ...chosen, [pose]: undefined })}>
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
          {picture.loading ? 'Wczytywanie zdjęcia…' : 'Puste pola się nie zapiszą.'}
        </p>
      )}
      <div className="row even">
        <button className="btn secondary cancel" onClick={cancel}>
          Anuluj
        </button>
        <button className="btn" disabled={busy || poses.length === 0} onClick={() => void save()}>
          Zapisz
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
          Wybrane zdjęcia nie zostaną zapisane.
        </LeaveUnsaved>
      )}
    </Dialog>
  );
}
