import { useRef, useState } from 'react';
import { exportBackup, plural, readBackupFile, restoreFromBackup, useLastExport, useTrainingHome, type ParsedBackup } from '../../../core';
import { ArrowsIcon, CheckIcon, Dialog, StatusCard, WarningIcon } from '../../components';
import { applyTheme } from '../../theme';

const DATE = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });
const DATE_TIME = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** The hour, and a number with its noun, stay in one line. */
const dateTime = (at: number) => DATE_TIME.format(at).replace(/ (\S+) (\S+)$/, ' $1\u00a0$2');
const count = (n: number, one: string, few: string, many: string) => `${n}\u00a0${plural(n, one, few, many)}`;

/** Spec §11: export everything to one file, restore from it (with confirmation). */
export function BackupCard() {
  const lastExport = useLastExport();
  const home = useTrainingHome();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<'export' | 'read' | 'restore' | null>(null);
  const [msg, setMsg] = useState<{ error: boolean; text: string } | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const [pending, setPending] = useState<ParsedBackup | null>(null);

  async function exportNow() {
    setBusy('export');
    setMsg(null);
    try {
      const { outcome } = await exportBackup();
      // Saved: the card with its new date and tick says so.
      if (outcome === 'cancelled') setMsg({ error: false, text: 'Anulowano. Kopia nie została zapisana.' });
      else setJustSaved(true);
    } catch (e) {
      setMsg({ error: true, text: e instanceof Error ? e.message : 'Nie udało się utworzyć kopii' });
    } finally {
      setBusy(null);
    }
  }

  async function readFile(file: File) {
    setBusy('read');
    setMsg(null);
    setPending(null);
    try {
      setPending(await readBackupFile(file));
    } catch (e) {
      setMsg({ error: true, text: e instanceof Error ? e.message : 'Nie udało się odczytać pliku.' });
    } finally {
      setBusy(null);
    }
  }

  async function restore() {
    if (!pending) return;
    setBusy('restore');
    try {
      const { theme } = await restoreFromBackup(pending);
      applyTheme(theme);
      setJustSaved(false);
      setPending(null);
      setMsg({ error: false, text: 'Przywrócono dane z kopii.' });
    } catch (e) {
      setPending(null); // the message is on the page, under the window
      setMsg({ error: true, text: `Nie udało się przywrócić: dane nie zostały zmienione. ${e instanceof Error ? e.message : ''}` });
    } finally {
      setBusy(null);
    }
  }

  const c = pending?.counts;
  return (
    <>
      {/* Always here, so that screen readers read out what changes in it. */}
      <div role="status">
        {lastExport !== undefined && home && (
          <Status busy={busy === 'export'} lastExport={lastExport} old={!!home.backupReminder} justSaved={justSaved} />
        )}
      </div>
      <button className="btn action page-btn" disabled={busy !== null} onClick={exportNow}>
        Eksportuj kopię
      </button>
      <button className="btn raised page-btn" disabled={busy !== null} onClick={() => input.current?.click()}>
        {busy === 'read' ? 'Czytanie pliku…' : 'Przywróć z kopii…'}
      </button>
      <input
        ref={input}
        type="file"
        accept=".zip,application/zip"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void readFile(f);
          e.target.value = '';
        }}
      />
      <div role="status">{msg && <p className={msg.error ? 'page-message error' : 'page-message'}>{msg.text}</p>}</div>
      <p className="muted page-note">
        Wszystkie dane i zdjęcia w jednym pliku .zip. Plik zostaje tam, gdzie go zapiszesz: aplikacja niczego nie wysyła.
        Nie ma hasła, więc trzymaj go w bezpiecznym miejscu.
      </p>

      {pending && c && (
        <Dialog
          label="Potwierdź przywrócenie"
          className="window"
          role="alertdialog"
          // Not in the middle of replacing the data.
          onClose={() => busy === null && setPending(null)}
        >
          <h2>Przywrócić dane z kopii?</h2>
          <div className="surface-card">
            <p>
              <strong>{dateTime(pending.exportedAt)}</strong>
            </p>
            <p className="small muted">
              {[
                count(c.sessions, 'trening', 'treningi', 'treningów'),
                count(c.sets, 'seria', 'serie', 'serii'),
                count(c.plans, 'plan', 'plany', 'planów'),
                count(c.exercises, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń'),
                count(c.measurements, 'pomiar', 'pomiary', 'pomiarów'),
                count(c.photos, 'zdjęcie', 'zdjęcia', 'zdjęć'),
              ].join(', ')}
            </p>
          </div>
          <p className="small">
            <strong>Wszystkie obecne dane w aplikacji zostaną zastąpione danymi z kopii.</strong> Jeśli masz tu coś nowszego,
            najpierw wyeksportuj kopię.
            <br />
            <strong>Tej operacji nie da się cofnąć!</strong>
          </p>
          <div className="row stack">
            <button className="btn" disabled={busy !== null} onClick={() => setPending(null)}>
              Anuluj
            </button>
            <button className="btn secondary neutral" disabled={busy !== null} onClick={restore}>
              {busy === 'restore' ? 'Przywracanie…' : 'Zastąp moje dane'}
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

/** How things are now: is there a backup, and from when. */
function Status({ busy, lastExport, old, justSaved }: { busy: boolean; lastExport: number | null; old: boolean; justSaved: boolean }) {
  const warning = (
    <span className="status-mark">
      <WarningIcon />
    </span>
  );
  if (busy)
    return (
      <StatusCard
        title="Tworzenie kopii…"
        mark={
          <span className="status-mark turning">
            <ArrowsIcon />
          </span>
        }
      >
        To chwilę potrwa.
      </StatusCard>
    );
  if (lastExport === null)
    return (
      <StatusCard title="Nie masz jeszcze kopii" mark={warning}>
        Zapisz ją, żeby nie stracić danych.
      </StatusCard>
    );
  if (old)
    return (
      <StatusCard title={'Kopia starsza niż 30\u00a0dni'} mark={warning}>
        Ostatnia kopia: <span className="version">{DATE.format(lastExport)}</span>
      </StatusCard>
    );
  return (
    <StatusCard
      title="Ostatnia kopia"
      mark={
        <span className={justSaved ? 'start-tick fresh' : 'start-tick'}>
          <CheckIcon />
        </span>
      }
    >
      {dateTime(lastExport)}
    </StatusCard>
  );
}
