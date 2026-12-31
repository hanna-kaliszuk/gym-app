import { useRef, useState } from 'react';
import { addPhotos, dateKey, photoBefore, preparePicture, type Photo, type PhotoCrop, type PhotoPose, type Picture } from '../../../core';
import { CameraIcon, CrossIcon, Dialog, TextField } from '../../components';
import { LeaveUnsaved } from '../RemoveFromDay';
import { CropWindow } from './CropWindow';
import { FramedPhoto } from './PhotoImage';
import { POSES } from './photoTexts';

type Chosen = { picture: Picture; crop?: PhotoCrop };

/** Up to three photos of one day, a field for each pose. A chosen picture is cropped at once. */
export function AddPhotosWindow({ photos, onSaved, onClose }: { photos: Photo[]; onSaved?: (poses: PhotoPose[]) => void; onClose: () => void }) {
  const [date, setDate] = useState(() => dateKey(new Date()));
  const [chosen, setChosen] = useState<Partial<Record<PhotoPose, Chosen>>>({});
  const [cropping, setCropping] = useState<(Chosen & { pose: PhotoPose }) | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<PhotoPose | 'saving' | null>(null);
  const [leaving, setLeaving] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const field = useRef<PhotoPose>('front');

  const poses = POSES.map((p) => p.value).filter((pose) => chosen[pose]);
  const cancel = () => (poses.length > 0 ? setLeaving(true) : onClose());

  const choose = async (file: File) => {
    const pose = field.current;
    setBusy(pose);
    setError('');
    try {
      setCropping({ pose, picture: await preparePicture(file) });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się dodać zdjęcia');
    } finally {
      setBusy(null);
    }
  };
  const save = async () => {
    if (busy) return;
    setBusy('saving');
    try {
      await addPhotos(
        date,
        poses.map((pose) => ({ pose, ...chosen[pose]! })),
      );
      onSaved?.(poses);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się zapisać');
      setBusy(null);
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
                disabled={busy !== null}
                onClick={() => {
                  if (photo) return setCropping({ pose, ...photo });
                  field.current = pose;
                  input.current?.click();
                }}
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
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void choose(file);
        }}
      />
      {error ? (
        <p className="error hint" role="alert">
          {error}
        </p>
      ) : (
        <p className="muted hint" role="status">
          {busy && busy !== 'saving' ? 'Wczytywanie zdjęcia…' : 'Puste pola się nie zapiszą.'}
        </p>
      )}
      <div className="row even">
        <button className="btn secondary cancel" onClick={cancel}>
          Anuluj
        </button>
        <button className="btn" disabled={busy !== null || poses.length === 0} onClick={() => void save()}>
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
