import { useEffect, useRef, useState } from 'react';
import {
  dateKey,
  deletePhoto,
  replacePhoto,
  updatePhoto,
  usePhotos,
  type Photo,
  type PhotoPose,
} from '../../../core';
import { BackLink } from '../../components';

const POSES: { value: PhotoPose; label: string }[] = [
  { value: 'front', label: 'Przód' },
  { value: 'side', label: 'Bok' },
  { value: 'back', label: 'Tył' },
];
const poseLabel = (p: PhotoPose) => POSES.find((x) => x.value === p)!.label;
const DATE = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });
const fmtKey = (k: string) => {
  const [y, m, d] = k.split('-').map(Number) as [number, number, number];
  return DATE.format(new Date(y, m - 1, d));
};
/**
 * Object URL for a stored photo, revoked when no longer shown. Keyed by id + size + rev,
 * because every database re-read returns new (equal) buffers — re-creating the URL would
 * flicker; `rev` changes only when the picture is replaced.
 */
function Img({ photo, size, alt, className }: { photo: Photo; size: 'image' | 'thumb'; alt: string; className?: string }) {
  const [url, setUrl] = useState<string>();
  const data = photo[size];
  useEffect(() => {
    const u = URL.createObjectURL(new Blob([data], { type: photo.mime }));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [photo.id, size, photo.rev]); // eslint-disable-line react-hooks/exhaustive-deps
  return url ? <img src={url} alt={alt} className={className} /> : <div className={`${className ?? ''} img-placeholder`} />;
}

/** The page of one photo. */
export function PhotoPage({ photoId, onBack }: { photoId: string; onBack: () => void }) {
  const photos = usePhotos();
  if (!photos) return null;
  const photo = photos.find((p) => p.id === photoId);
  if (!photo) return <BackLink onClick={onBack} label="Postępy" />;
  return <PhotoEditor photo={photo} onBack={onBack} />;
}

function PosePicker({ value, onChange, name }: { value: PhotoPose; onChange: (p: PhotoPose) => void; name: string }) {
  return (
    <div className="segmented three" role="radiogroup" aria-label={name}>
      {POSES.map((p) => (
        <button key={p.value} role="radio" aria-checked={value === p.value} onClick={() => onChange(p.value)}>
          {p.label}
        </button>
      ))}
    </div>
  );
}

/** Edit one photo: pose, date, replace the picture, delete. Every change is saved at once. */
function PhotoEditor({ photo, onBack }: { photo: Photo; onBack: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ error: boolean; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function run(action: () => Promise<void>, done: string) {
    setBusy(true);
    setMsg(null);
    try {
      await action();
      setMsg({ error: false, text: done });
    } catch (e) {
      setMsg({ error: true, text: e instanceof Error ? e.message : 'Nie udało się zapisać' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <BackLink onClick={onBack} label="Postępy" />
      <div className="card form">
        <h2>Edytuj zdjęcie</h2>
        <Img photo={photo} size="image" alt={`${poseLabel(photo.pose)}, ${fmtKey(photo.date)}`} className="full-photo" />

        <PosePicker
          value={photo.pose}
          name="Ujęcie"
          onChange={(pose) => void run(() => updatePhoto(photo.id, { pose }), `Zapisano: ${poseLabel(pose).toLowerCase()}.`)}
        />
        <label className="field">
          <span>Data zdjęcia</span>
          <input
            className="input"
            type="date"
            value={photo.date}
            max={dateKey(new Date())}
            onChange={(e) => {
              const date = e.target.value;
              if (date) void run(() => updatePhoto(photo.id, { date }), `Zapisano datę: ${fmtKey(date)}.`);
            }}
          />
        </label>

        <input
          ref={input}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void run(() => replacePhoto(photo.id, f), 'Zdjęcie zamienione.');
          }}
        />
        <button className="btn secondary" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? 'Zapisywanie…' : 'Zamień zdjęcie…'}
        </button>
        {msg && (
          <p className={msg.error ? 'error small' : 'small'} role="status">
            {msg.text}
          </p>
        )}

        {!confirmDelete ? (
          <button className="btn secondary" disabled={busy} onClick={() => setConfirmDelete(true)}>
            Usuń zdjęcie
          </button>
        ) : (
          <div className="notice" role="alertdialog" aria-label="Potwierdź usunięcie zdjęcia">
            <p>
              <strong>Usunąć to zdjęcie z telefonu?</strong> Tego nie da się cofnąć (chyba że masz kopię zapasową).
            </p>
            <button className="btn" onClick={() => setConfirmDelete(false)}>
              Anuluj
            </button>
            <button
              className="btn secondary"
              onClick={async () => {
                await deletePhoto(photo.id);
                onBack();
              }}
            >
              Tak, usuń zdjęcie
            </button>
          </div>
        )}
      </div>
    </>
  );
}
