import { useState } from 'react';
import { dateKey, photoBefore, savePhoto, type Photo, type PhotoCrop, type Picture } from '../../../core';
import { CameraIcon, Choice, Dialog, TextField } from '../../components';
import { LeaveUnsaved } from '../RemoveFromDay';
import { CropWindow } from './CropWindow';
import { FramedPhoto } from './PhotoImage';
import { POSES } from './photoTexts';
import { usePicture } from './usePicture';

/** The day, the pose and the picture of a photo; saved together. A new picture is cropped at once. */
export function EditPhotoWindow({ photo, photos, onClose }: { photo: Photo; photos: Photo[]; onClose: () => void }) {
  const [date, setDate] = useState(photo.date);
  const [pose, setPose] = useState(photo.pose);
  const [replaced, setReplaced] = useState<{ picture: Picture; crop: PhotoCrop } | null>(null);
  const [cropping, setCropping] = useState<Picture | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const picture = usePicture(setError);

  const changed = date !== photo.date || pose !== photo.pose || replaced !== null;
  const cancel = () => (changed ? setLeaving(true) : onClose());
  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      if (changed) await savePhoto(photo.id, { date, pose, ...replaced });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się zapisać');
      setSaving(false);
    }
  };

  const title = 'Popraw zdjęcie';
  return (
    <Dialog label={title} className="window photo" tapOutside={false} onClose={cancel}>
      <h2>{title}</h2>
      <div className="photo-edit">
        <FramedPhoto {...(replaced ?? { picture: photo, crop: photo.crop })} />
        <div>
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
          <button className="btn secondary neutral" disabled={picture.loading} onClick={() => picture.choose(setCropping)}>
            <CameraIcon />
            Zamień zdjęcie
          </button>
        </div>
      </div>
      <h3>Ujęcie</h3>
      <Choice label="Ujęcie" options={POSES} value={pose} onChange={setPose} />
      {picture.input}
      {error && (
        <p className="error hint" role="alert">
          {error}
        </p>
      )}
      <div className="row even">
        <button className="btn secondary cancel" onClick={cancel}>
          Anuluj
        </button>
        <button className="btn" disabled={saving || picture.loading} onClick={() => void save()}>
          Zapisz
        </button>
      </div>
      {cropping && (
        <CropWindow
          picture={cropping}
          before={photoBefore(
            photos.filter((p) => p.id !== photo.id),
            pose,
            date,
          )}
          onDone={(crop) => {
            setReplaced({ picture: cropping, crop });
            setCropping(null);
          }}
          onClose={() => setCropping(null)}
        />
      )}
      {leaving && (
        <LeaveUnsaved onLeave={onClose} onClose={() => setLeaving(false)}>
          Zmiany w&nbsp;zdjęciu nie zostaną zapisane.
        </LeaveUnsaved>
      )}
    </Dialog>
  );
}
