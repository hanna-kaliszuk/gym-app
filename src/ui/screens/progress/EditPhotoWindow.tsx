import { useState } from 'react';
import { dateKey, errorText, photoBefore, savePhoto, type Photo, type PhotoCrop, type Picture } from '../../../core';
import { CameraIcon, Choice, Dialog, TextField } from '../../components';
import { LeaveUnsaved } from '../RemoveFromDay';
import { CropWindow } from './CropWindow';
import { FramedPhoto } from './PhotoImage';
import { POSES } from './photoTexts';
import { usePicture } from './usePicture';
import { T } from '../../texts';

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
      setError(errorText(e, T.common.notSaved));
      setSaving(false);
    }
  };

  const title = T.photo.edit;
  return (
    <Dialog label={title} className="window photo" tapOutside={false} onClose={cancel}>
      <h2>{title}</h2>
      <div className="photo-edit">
        <FramedPhoto {...(replaced ?? { picture: photo, crop: photo.crop })} />
        <div>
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
          <button className="btn secondary neutral" disabled={picture.loading} onClick={() => picture.choose(setCropping)}>
            <CameraIcon />
            {T.photo.replace}
          </button>
        </div>
      </div>
      <h3>{T.photo.pose}</h3>
      <Choice label={T.photo.pose} options={POSES} value={pose} onChange={setPose} />
      {picture.input}
      {error && (
        <p className="error hint" role="alert">
          {error}
        </p>
      )}
      <div className="row even">
        <button className="btn secondary cancel" onClick={cancel}>
          {T.common.cancel}
        </button>
        <button className="btn" disabled={saving || picture.loading} onClick={() => void save()}>
          {T.common.save}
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
          {T.photo.changesLost}
        </LeaveUnsaved>
      )}
    </Dialog>
  );
}
