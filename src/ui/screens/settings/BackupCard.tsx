import { useRef, useState } from 'react';
import { exportBackup, plural, readBackupFile, restoreFromBackup, useLastExport, useTrainingHome, type ParsedBackup } from '../../../core';
import { Dialog, WarningIcon } from '../../components';
import { applyTheme } from '../../theme';

const DATE = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Spec §11: export everything to one file, restore from it (with confirmation). */
export function BackupCard() {
  const lastExport = useLastExport();
  const reminder = useTrainingHome()?.backupReminder;
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<'export' | 'read' | 'restore' | null>(null);
  const [msg, setMsg] = useState<{ error: boolean; text: string } | null>(null);
  const [pending, setPending] = useState<ParsedBackup | null>(null);

  async function exportNow() {
    setBusy('export');
    setMsg(null);
    try {
      const { outcome: result, sizeBytes } = await exportBackup();
      if (result === 'cancelled') {
        setMsg({ error: false, text: 'Anulowano — kopia nie została zapisana.' });
      } else {
        const mb = (sizeBytes / 1_048_576).toFixed(1).replace('.', ',');
        setMsg({
          error: false,
          text:
            result === 'shared'
              ? `Kopia gotowa (${mb} MB). Zapisz ją w Plikach lub na iCloud Drive.`
              : `Kopia pobrana (${mb} MB).`,
        });
      }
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
      setPending(null);
      setMsg({ error: false, text: 'Przywrócono dane z kopii.' });
    } catch (e) {
      setPending(null); // the message is on the page, under the window
      setMsg({ error: true, text: `Nie udało się przywrócić — dane nie zostały zmienione. ${e instanceof Error ? e.message : ''}` });
    } finally {
      setBusy(null);
    }
  }

  const c = pending?.counts;
  return (
    <div className="card form">
      {lastExport !== undefined && reminder !== undefined && (
        <p className={`backup-state ${lastExport === null || reminder ? 'warning' : ''}`}>
          {lastExport === null || reminder ? <WarningIcon /> : <span className="ok-mark" aria-hidden="true">✓</span>}
          <span>
            {lastExport === null ? (
              'Nie masz jeszcze kopii zapasowej.'
            ) : (
              <>
                {reminder ? 'Ostatnia kopia ma ponad 30 dni' : 'Ostatnia kopia'}: {DATE.format(lastExport)}
              </>
            )}
          </span>
        </p>
      )}
      <p className="muted small">
        Wszystkie dane i zdjęcia w jednym pliku .zip. Plik zostaje tam, gdzie go zapiszesz — aplikacja niczego nie wysyła.
        Nie ma hasła, więc trzymaj go w bezpiecznym miejscu.
      </p>
      <button className="btn" disabled={busy !== null} onClick={exportNow}>
        {busy === 'export' ? 'Tworzenie kopii…' : 'Eksportuj kopię'}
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
      <button className="btn secondary" disabled={busy !== null} onClick={() => input.current?.click()}>
        {busy === 'read' ? 'Czytanie pliku…' : 'Przywróć z kopii…'}
      </button>

      {pending && c && (
        <Dialog
          label="Potwierdź przywrócenie"
          className="popup"
          role="alertdialog"
          // Not in the middle of replacing the data.
          onClose={() => busy === null && setPending(null)}
        >
          <h2>Przywrócić dane z kopii?</h2>
          <p>
            <strong>Kopia z {DATE.format(pending.exportedAt)}</strong>
            <br />
            {c.sessions} {plural(c.sessions, 'trening', 'treningi', 'treningów')}, {c.sets} {plural(c.sets, 'seria', 'serie', 'serii')},{' '}
            {c.plans} {plural(c.plans, 'plan', 'plany', 'planów')}, {c.exercises}{' '}
            {plural(c.exercises, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')}, {c.measurements}{' '}
            {plural(c.measurements, 'pomiar', 'pomiary', 'pomiarów')}, {c.photos} {plural(c.photos, 'zdjęcie', 'zdjęcia', 'zdjęć')}
          </p>
          <p className="small">
            <strong>Wszystkie obecne dane w aplikacji zostaną zastąpione danymi z kopii.</strong> Tego nie da się cofnąć — jeśli
            masz tu coś nowszego, najpierw wyeksportuj kopię.
          </p>
          <button className="btn danger-btn" disabled={busy !== null} onClick={restore}>
            {busy === 'restore' ? 'Przywracanie…' : 'Zastąp moje dane'}
          </button>
          <button className="btn secondary" disabled={busy !== null} onClick={() => setPending(null)}>
            Anuluj
          </button>
        </Dialog>
      )}
      {msg && (
        <p className={msg.error ? 'error small' : 'small'} role="status">
          {msg.text}
        </p>
      )}
    </div>
  );
}
