import { useEffect, useState } from 'react';
import { APP_VERSION as CURRENT, applyUpdate, checkForUpdates, useUpdateReady, type UpdateStatus } from '../../../core';
import { ArrowsIcon, CheckIcon, ExclamationIcon, StatusCard } from '../../components';
import { GIVE_UP_MS, SPIN_MS } from '../../UpdateWindow';
import { T } from '../../texts';

const DATE = new Intl.DateTimeFormat(T.locale, { day: 'numeric', month: 'long', year: 'numeric' });
const fmt = (k: string) => {
  const [y, m, d] = k.split('-').map(Number) as [number, number, number];
  return DATE.format(new Date(y, m - 1, d));
};

type State = { kind: 'idle' } | { kind: 'checking' } | UpdateStatus;

/**
 * "Sprawdź aktualizacje": compares this app with the published one (its own address only —
 * the app never talks to GitHub or anything else) and offers the new version with its changes.
 */
export function UpdatesCard() {
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [updating, setUpdating] = useState(false);
  const ready = useUpdateReady();

  async function check() {
    setState({ kind: 'checking' });
    setState(await checkForUpdates());
  }

  // Already downloaded in the background: offer it at once, and look up what is new.
  useEffect(() => {
    if (ready) void check();
  }, [ready]);

  useEffect(() => {
    if (!updating) return;
    const start = window.setTimeout(applyUpdate, SPIN_MS);
    const giveUp = window.setTimeout(() => setUpdating(false), GIVE_UP_MS); // no reload came
    return () => {
      window.clearTimeout(start);
      window.clearTimeout(giveUp);
    };
  }, [updating]);

  const available = ready || state.kind === 'available';
  const changes = state.kind === 'available' ? state.changes : [];

  return (
    <>
      {/* Always here, so that screen readers read out what changes in it. */}
      <div role="status">
        <Status kind={updating ? 'updating' : available ? 'available' : state.kind} />
      </div>
      {available && !updating && changes.length > 0 && (
        <div className="surface-card">
          {changes.map((r) => (
            <div key={r.version}>
              <p className="muted">{fmt(r.date)}</p>
              <ul className="changes">
                {r.changes.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      {!available && (
        <button className="btn raised page-btn" disabled={state.kind === 'checking'} onClick={check}>
          <span className={state.kind === 'checking' ? 'btn-icon turning' : 'btn-icon'}>
            <ArrowsIcon />
          </span>
          {T.update.check}
        </button>
      )}
      {available && !updating && (
        <>
          <button className="btn action update-btn page-btn" disabled={!ready} onClick={() => setUpdating(true)}>
            {ready ? T.update.update : T.update.downloading}
          </button>
          <p className="muted page-note">{T.update.dataStays}</p>
        </>
      )}
    </>
  );
}

/** How things are now: a few words, and the same in a picture. */
function Status({ kind }: { kind: State['kind'] | 'updating' }) {
  const version = <span className="version">{T.update.version(CURRENT.version)}</span>;
  switch (kind) {
    case 'updating':
      return (
        <StatusCard
          title={T.update.updating}
          mark={
            <span className="status-mark turning">
              <ArrowsIcon />
            </span>
          }
        >
          {T.update.reopens}
        </StatusCard>
      );
    case 'available':
      return (
        <StatusCard
          title={T.update.available}
          mark={
            <span className="status-mark">
              <span className="update-mark">
                <ExclamationIcon />
              </span>
            </span>
          }
        >
          {T.update.youHave(<span className="version">{CURRENT.version}</span>)}
        </StatusCard>
      );
    case 'latest':
      return (
        <StatusCard
          title={T.update.latest}
          mark={
            <span className="start-tick fresh">
              <CheckIcon />
            </span>
          }
        >
          <span className="version">{CURRENT.version}</span>
        </StatusCard>
      );
    case 'checking':
      return (
        <StatusCard title={T.update.checking}>
          {version}
        </StatusCard>
      );
    case 'offline':
      return (
        <StatusCard title={T.update.offline}>
          {T.update.tryLater} {version}
        </StatusCard>
      );
    case 'publishing':
      return (
        <StatusCard title={T.update.almostReady}>
          {T.update.publishing}
        </StatusCard>
      );
    case 'unsupported':
      return (
        <StatusCard title={T.update.notChecked}>
          {T.update.unsupported}
        </StatusCard>
      );
    case 'idle':
      return (
        <StatusCard title={T.update.yours}>
          <span className="version">{CURRENT.version}</span>
        </StatusCard>
      );
  }
}
