import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { dragCrop, MIDDLE, zoomCrop, type Photo, type PhotoCrop, type Picture } from '../../../core';
import { Dialog } from '../../components';
import { dateOf, dayOf } from '../../format';
import { FramedPhoto, PhotoImage, pictureStyle } from './PhotoImage';

const KEYS: Record<string, [number, number]> = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] };

/** Which part of a photo is shown: moved with one finger, enlarged with two. `before` lies pale over it, to line the body up. */
export function CropWindow({
  picture,
  crop: given = MIDDLE,
  before,
  onDone,
  onClose,
}: {
  picture: Picture | Photo;
  crop?: PhotoCrop;
  before: Photo | null;
  onDone: (crop: PhotoCrop) => void | Promise<void>;
  onClose: () => void;
}) {
  const [crop, setCrop] = useState(given);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());

  // The middle of the fingers and how far apart they are, in the size of the frame.
  const grip = () => {
    const box = frame.current!.getBoundingClientRect();
    const [a, b = a] = [...fingers.current.values()] as [{ x: number; y: number }, { x: number; y: number }?];
    return { x: ((a.x + b.x) / 2 - box.left) / box.width, y: ((a.y + b.y) / 2 - box.top) / box.height, apart: Math.hypot(a.x - b.x, a.y - b.y) };
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (fingers.current.size === 2) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!fingers.current.has(e.pointerId)) return;
    const from = grip();
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const to = grip();
    setCrop((c) => {
      const moved = dragCrop(picture, c, to.x - from.x, to.y - from.y);
      return from.apart > 0 && to.apart > 0 ? zoomCrop(picture, moved, to.apart / from.apart, to) : moved;
    });
  };
  const up = (e: PointerEvent<HTMLDivElement>) => void fingers.current.delete(e.pointerId);
  const key = (e: KeyboardEvent) => {
    const by = KEYS[e.key];
    const zoom = e.key === '+' || e.key === '=' ? 1.1 : e.key === '-' ? 1 / 1.1 : null;
    if (!by && !zoom) return;
    e.preventDefault();
    setCrop((c) => (by ? dragCrop(picture, c, ...by) : zoomCrop(picture, c, zoom!)));
  };
  const done = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await onDone(crop);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się zapisać');
      setSaving(false);
    }
  };

  const title = 'Kadruj zdjęcie';
  return (
    <Dialog label={title} className="window photo" tapOutside={false} onClose={onClose}>
      <h2>{title}</h2>
      <div
        className="photo-crop"
        role="group"
        aria-label="Zdjęcie: strzałki przesuwają, plus i minus zmieniają powiększenie"
        tabIndex={0}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={key}
      >
        <div className="crop-frame" ref={frame}>
          <PhotoImage picture={picture} style={pictureStyle(picture, crop)} />
          <div className="crop-edge">{before && <FramedPhoto picture={before} crop={before.crop} />}</div>
        </div>
      </div>
      {error ? (
        <p className="error hint" role="alert">
          {error}
        </p>
      ) : (
        <p className="muted hint">
          Przesuń i&nbsp;powiększ palcami
          {before && `, żeby pasowało do zdjęcia z\u00a0${dayOf(dateOf(before.date).getTime()).replaceAll(' ', '\u00a0')}`}.
        </p>
      )}
      <div className="row even">
        <button className="btn secondary cancel" onClick={onClose}>
          Anuluj
        </button>
        <button className="btn" disabled={saving} onClick={() => void done()}>
          Gotowe
        </button>
      </div>
    </Dialog>
  );
}
