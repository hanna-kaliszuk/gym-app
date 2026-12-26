import { useEffect, useState } from 'react';
import { APP_VERSION as CURRENT, applyUpdate, checkForUpdates, useUpdateReady, type UpdateStatus } from '../../../core';

const DATE = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });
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
  const ready = useUpdateReady();

  async function check() {
    setState({ kind: 'checking' });
    setState(await checkForUpdates());
  }

  // Already downloaded in the background: offer it at once, and look up what is new.
  useEffect(() => {
    if (ready) void check();
  }, [ready]);
  const available = ready || state.kind === 'available';

  return (
    <div className="card form">
      <p>
        Wersja <strong className="version">{CURRENT.version}</strong>
      </p>
      {!ready && (
        <button className="btn secondary" disabled={state.kind === 'checking'} onClick={check}>
          {state.kind === 'checking' ? 'Sprawdzanie…' : 'Sprawdź aktualizacje'}
        </button>
      )}

      {/* Always here, so that screen readers read out what appears in it. */}
      <div role="status">
        {!available && state.kind === 'latest' && <p className="small">Masz najnowszą wersję.</p>}
        {!available && state.kind === 'publishing' && (
          <p className="small">Nowa wersja jest właśnie publikowana — spróbuj ponownie za kilka minut.</p>
        )}
        {!available && state.kind === 'offline' && <p className="small">Brak połączenia z internetem — spróbuj później.</p>}
        {!available && state.kind === 'unsupported' && (
          <p className="small muted">
            Nie udało się sprawdzić. Aktualizacje działają w aplikacji otwartej z ekranu głównego (lub z opublikowanego adresu).
          </p>
        )}
        {available && (
          <div className="notice">
            <p>
              <strong>Dostępna nowa wersja.</strong>
            </p>
            {(state.kind === 'available' ? state.changes : []).map((r) => (
              <div key={r.version}>
                <p className="small muted">{fmt(r.date)}</p>
                <ul className="changes">
                  {r.changes.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </div>
            ))}
            <p className="small muted">Twoje dane zostają — aktualizacja zmienia tylko aplikację.</p>
            <button className="btn" disabled={!ready} onClick={applyUpdate}>
              {ready ? 'Zaktualizuj teraz' : 'Pobieranie nowej wersji…'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
