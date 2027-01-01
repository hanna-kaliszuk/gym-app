import { useRef, useState } from 'react';
import { errorText, exportBackup, readBackupFile, restoreFromBackup, useLastExport, useTrainingHome, type ParsedBackup } from '../../../core';
import { ArrowsIcon, CheckIcon, Dialog, StatusCard, WarningIcon } from '../../components';
import { applyTheme } from '../../theme';
import { T } from '../../texts';

const DATE = new Intl.DateTimeFormat(T.locale, { day: 'numeric', month: 'long', year: 'numeric' });
const DATE_TIME = new Intl.DateTimeFormat(T.locale, { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** The hour stays in one line. */
const dateTime = (at: number) => DATE_TIME.format(at).replace(/ (\S+) (\S+)$/, ' $1\u00a0$2');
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
      if (outcome === 'cancelled') setMsg({ error: false, text: T.backup.cancelled });
      else setJustSaved(true);
    } catch (e) {
      setMsg({ error: true, text: errorText(e, T.backup.notMade) });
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
      setMsg({ error: true, text: errorText(e, T.common.fileNotRead) });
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
      setMsg({ error: false, text: T.backup.restored });
    } catch (e) {
      setPending(null); // the message is on the page, under the window
      setMsg({ error: true, text: T.backup.notRestored(errorText(e, '')) });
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
        {T.backup.export}
      </button>
      <button className="btn raised page-btn" disabled={busy !== null} onClick={() => input.current?.click()}>
        {busy === 'read' ? T.backup.reading : T.backup.restoreFrom}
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
        {T.backup.about}
      </p>

      {pending && c && (
        <Dialog
          label={T.backup.confirm}
          className="window"
          role="alertdialog"
          // Not in the middle of replacing the data.
          onClose={() => busy === null && setPending(null)}
        >
          <h2>{T.backup.ask}</h2>
          <div className="surface-card">
            <p>
              <strong>{dateTime(pending.exportedAt)}</strong>
            </p>
            <p className="small muted">
              {T.backup.contents(c)}
            </p>
          </div>
          <p className="small">
            <strong>{T.backup.willReplace}</strong> {T.backup.exportFirst}
            <br />
            <strong>{T.common.noUndo}</strong>
          </p>
          <div className="row stack">
            <button className="btn" disabled={busy !== null} onClick={() => setPending(null)}>
              {T.common.cancel}
            </button>
            <button className="btn secondary neutral" disabled={busy !== null} onClick={restore}>
              {busy === 'restore' ? T.backup.restoring : T.backup.replace}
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
        title={T.backup.making}
        mark={
          <span className="status-mark turning">
            <ArrowsIcon />
          </span>
        }
      >
        {T.backup.takesAWhile}
      </StatusCard>
    );
  if (lastExport === null)
    return (
      <StatusCard title={T.backup.none} mark={warning}>
        {T.backup.saveIt}
      </StatusCard>
    );
  if (old)
    return (
      <StatusCard title={T.backup.old} mark={warning}>
        {T.backup.lastOn(<span className="version">{DATE.format(lastExport)}</span>)}
      </StatusCard>
    );
  return (
    <StatusCard
      title={T.backup.last}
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
