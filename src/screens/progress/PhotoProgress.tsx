import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState } from 'react';
import { db } from '../../db/db';
import { addPhoto, deletePhoto, replacePhotoImage, updatePhoto } from '../../db/body';
import type { Photo, PhotoPose } from '../../db/types';
import { dateKey } from '../../domain/dates';
import { nearestPhoto, nowVsThreeMonths } from '../../domain/progress';
import { processPhoto } from '../../photos/processImage';
import { BackLink } from '../../ui';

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
/** Short form for the narrow comparison pickers: 4.10.2026. */
const SHORT = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'numeric', year: 'numeric' });
const fmtShort = (k: string) => {
  const [y, m, d] = k.split('-').map(Number) as [number, number, number];
  return SHORT.format(new Date(y, m - 1, d));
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

type View = { kind: 'list' } | { kind: 'photo'; id: string };

export function PhotoProgress() {
  const [view, setView] = useState<View>({ kind: 'list' });
  const photos = useLiveQuery(() => db.photos.toArray());
  if (!photos) return null;

  if (view.kind === 'photo') {
    const p = photos.find((x) => x.id === view.id);
    if (!p) return <BackLink onClick={() => setView({ kind: 'list' })} label="Zdjęcia" />;
    return <PhotoEditor photo={p} onBack={() => setView({ kind: 'list' })} />;
  }

  const byDate = new Map<string, Photo[]>();
  for (const p of [...photos].sort((a, b) => b.date.localeCompare(a.date))) {
    byDate.set(p.date, [...(byDate.get(p.date) ?? []), p]);
  }

  return (
    <>
      <AddPhoto />
      {photos.length > 1 && <Compare photos={photos} onOpen={(id) => setView({ kind: 'photo', id })} />}
      {photos.length === 0 ? (
        <p className="muted">Brak zdjęć. Zdjęcia zostają tylko w tym telefonie (nic nie jest wysyłane).</p>
      ) : (
        <>
          <p className="muted small">Stuknij zdjęcie, żeby zmienić datę lub ujęcie, podmienić je albo usunąć.</p>
          {[...byDate.entries()].map(([date, list]) => (
            <div className="card" key={date}>
              <h2>{fmtKey(date)}</h2>
              <div className="thumbs">
                {list
                  .sort((a, b) => POSES.findIndex((x) => x.value === a.pose) - POSES.findIndex((x) => x.value === b.pose))
                  .map((p) => (
                    <button
                      key={p.id}
                      className="thumb"
                      aria-label={`Edytuj zdjęcie: ${poseLabel(p.pose)}, ${fmtKey(p.date)}`}
                      onClick={() => setView({ kind: 'photo', id: p.id })}
                    >
                      <Img photo={p} size="thumb" alt="" />
                      <span className="small">
                        {poseLabel(p.pose)} · <span className="edit-hint">Edytuj</span>
                      </span>
                    </button>
                  ))}
              </div>
            </div>
          ))}
        </>
      )}
    </>
  );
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

function AddPhoto() {
  const input = useRef<HTMLInputElement>(null);
  const [pose, setPose] = useState<PhotoPose>('front');
  const [date, setDate] = useState(() => dateKey(new Date()));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ error: boolean; text: string } | null>(null);

  async function onFile(file: File) {
    setBusy(true);
    setMsg(null);
    try {
      const processed = await processPhoto(file);
      await addPhoto(db, { date, pose, ...processed });
      setMsg({ error: false, text: `Dodano: ${poseLabel(pose).toLowerCase()}, ${fmtKey(date)}.` });
    } catch (e) {
      setMsg({ error: true, text: e instanceof Error ? e.message : 'Nie udało się dodać zdjęcia' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card form">
      <h2>Dodaj zdjęcie</h2>
      <PosePicker value={pose} onChange={setPose} name="Ujęcie" />
      <label className="field">
        <span>Data</span>
        <input className="input" type="date" value={date} max={dateKey(new Date())} onChange={(e) => setDate(e.target.value)} />
      </label>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void onFile(f);
          e.target.value = '';
        }}
      />
      <button className="btn" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? 'Zapisywanie…' : `Zrób lub wybierz zdjęcie (${poseLabel(pose).toLowerCase()})`}
      </button>
      {msg && <p className={msg.error ? 'error small' : 'small'}>{msg.text}</p>}
    </div>
  );
}

/** Two photos of a pose side by side: any two dates, or "now vs 3 months ago" (nearest photo). */
function Compare({ photos, onOpen }: { photos: Photo[]; onOpen: (id: string) => void }) {
  const [pose, setPose] = useState<PhotoPose>('front');
  const ofPose = photos.filter((p) => p.pose === pose).sort((a, b) => a.date.localeCompare(b.date));
  const dates = [...new Set(ofPose.map((p) => p.date))];
  const [a, setA] = useState<string>('');
  const [b, setB] = useState<string>('');

  // Default: "now vs 3 months ago" whenever the pose (or its photos) change.
  const preset = nowVsThreeMonths(photos, pose);
  useEffect(() => {
    setA(preset?.before.date ?? dates[0] ?? '');
    setB(preset?.after.date ?? dates[dates.length - 1] ?? '');
  }, [pose, photos.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const left = a ? nearestPhoto(ofPose, pose, a) : null;
  const right = b ? nearestPhoto(ofPose, pose, b) : null;

  return (
    <div className="card form">
      <h2>Porównanie</h2>
      <PosePicker value={pose} onChange={setPose} name="Ujęcie do porównania" />
      {dates.length < 2 ? (
        <p className="muted small">Potrzebne są co najmniej dwa zdjęcia z ujęcia „{poseLabel(pose).toLowerCase()}”.</p>
      ) : (
        <>
          <button
            className="btn secondary"
            disabled={!preset}
            onClick={() => {
              if (!preset) return;
              setA(preset.before.date);
              setB(preset.after.date);
            }}
          >
            Teraz vs 3 miesiące temu
          </button>
          <div className="two">
            <label className="field">
              <span>Wcześniej</span>
              <select className="select" value={a} onChange={(e) => setA(e.target.value)}>
                {dates.map((d) => (
                  <option key={d} value={d}>
                    {fmtShort(d)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Później</span>
              <select className="select" value={b} onChange={(e) => setB(e.target.value)}>
                {dates.map((d) => (
                  <option key={d} value={d}>
                    {fmtShort(d)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {left && right && (
            <div className="compare">
              {[left, right].map((p, i) => (
                <figure key={`${i}-${p.id}`}>
                  <button className="photo-btn" aria-label={`Edytuj zdjęcie z ${fmtKey(p.date)}`} onClick={() => onOpen(p.id)}>
                    <Img photo={p} size="image" alt="" />
                  </button>
                  <figcaption className="small">{fmtKey(p.date)}</figcaption>
                </figure>
              ))}
            </div>
          )}
        </>
      )}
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
      <BackLink onClick={onBack} label="Zdjęcia" />
      <div className="card form">
        <h2>Edytuj zdjęcie</h2>
        <Img photo={photo} size="image" alt={`${poseLabel(photo.pose)}, ${fmtKey(photo.date)}`} className="full-photo" />

        <PosePicker
          value={photo.pose}
          name="Ujęcie"
          onChange={(pose) => void run(() => updatePhoto(db, photo.id, { pose }), `Zapisano: ${poseLabel(pose).toLowerCase()}.`)}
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
              if (date) void run(() => updatePhoto(db, photo.id, { date }), `Zapisano datę: ${fmtKey(date)}.`);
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
            if (f) void run(async () => replacePhotoImage(db, photo.id, await processPhoto(f)), 'Zdjęcie zamienione.');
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
          <button className="btn danger-btn" disabled={busy} onClick={() => setConfirmDelete(true)}>
            Usuń zdjęcie
          </button>
        ) : (
          <div className="notice" role="alertdialog" aria-label="Potwierdź usunięcie zdjęcia">
            <p>
              <strong>Usunąć to zdjęcie z telefonu?</strong> Tego nie da się cofnąć (chyba że masz kopię zapasową).
            </p>
            <button
              className="btn danger-btn"
              onClick={async () => {
                await deletePhoto(db, photo.id);
                onBack();
              }}
            >
              Tak, usuń zdjęcie
            </button>
            <button className="btn secondary" onClick={() => setConfirmDelete(false)}>
              Anuluj
            </button>
          </div>
        )}
      </div>
    </>
  );
}
