import { useState } from 'react';
import { deletePhoto, photoBefore, savePhoto, type Photo } from '../../../core';
import { CropIcon, CrossIcon, Dialog, PencilIcon, TrashIcon } from '../../components';
import { dateOf, dayOf, LONG_DATE } from '../../format';
import { RoundButton } from '../DayHistory';
import { CropWindow } from './CropWindow';
import { EditPhotoWindow } from './EditPhotoWindow';
import { PhotoImage } from './PhotoImage';
import { poseLabel } from './photoTexts';
import { T } from '../../texts';

/** One whole photo, and what can be done with it. */
export function PhotoWindow({ photo, photos, onClose }: { photo: Photo; photos: Photo[]; onClose: () => void }) {
  const [window, setWindow] = useState<'crop' | 'edit' | 'delete' | null>(null);
  const close = () => setWindow(null);
  const date = LONG_DATE.format(dateOf(photo.date));
  const pose = poseLabel(photo.pose).toLowerCase();
  return (
    <Dialog label={T.photo.window(pose, date)} className="window photo" onClose={onClose}>
      <div className="today-head win-head">
        <h2>
          {date} <span>{pose}</span>
        </h2>
        <RoundButton label={T.common.close} onClick={onClose}>
          <CrossIcon />
        </RoundButton>
      </div>
      <div className="whole-photo">
        <PhotoImage picture={photo} alt={`${poseLabel(photo.pose)}, ${date}`} />
      </div>
      <div className="row photo-actions">
        <button className="btn secondary neutral" onClick={() => setWindow('crop')}>
          <CropIcon />
          {T.photo.crop}
        </button>
        <button className="btn secondary neutral" onClick={() => setWindow('edit')}>
          <PencilIcon />
          {T.photo.correct}
        </button>
        <button className="btn secondary neutral" onClick={() => setWindow('delete')}>
          <TrashIcon />
          {T.common.remove}
        </button>
      </div>
      {window === 'crop' && (
        <CropWindow
          picture={photo}
          crop={photo.crop}
          before={photoBefore(photos, photo.pose, photo.date)}
          onDone={async (crop) => {
            await savePhoto(photo.id, { crop });
            close();
          }}
          onClose={close}
        />
      )}
      {window === 'edit' && <EditPhotoWindow photo={photo} photos={photos} onClose={close} />}
      {window === 'delete' && <DeletePhoto photo={photo} onDeleted={onClose} onClose={close} />}
    </Dialog>
  );
}

function DeletePhoto({ photo, onDeleted, onClose }: { photo: Photo; onDeleted: () => void; onClose: () => void }) {
  const [error, setError] = useState('');
  const title = T.photo.askDelete;
  const remove = async () => {
    try {
      await deletePhoto(photo.id);
      onDeleted();
    } catch {
      setError(T.photo.notDeleted);
    }
  };
  return (
    <Dialog label={title} className="window photo" role="alertdialog" onClose={onClose}>
      <h2>{title}</h2>
      <p className="muted">
        <span className="main-text">
          {T.photo.gone[photo.pose](dayOf(dateOf(photo.date).getTime()).replaceAll(' ', '\u00a0'))}
        </span>
        <strong>{T.common.noUndo}</strong>
      </p>
      {error && (
        <p className="error hint" role="alert">
          {error}
        </p>
      )}
      <div className="row even">
        <button className="btn" onClick={onClose}>
          {T.common.cancel}
        </button>
        <button className="btn secondary neutral" onClick={() => void remove()}>
          {T.common.remove}
        </button>
      </div>
    </Dialog>
  );
}
