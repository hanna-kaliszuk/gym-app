import { useState } from 'react';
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

  return (
    <div className="card form">
      <h2>Aktualizacje</h2>
      <p className="small">
        Wersja aplikacji: <strong>{fmt(CURRENT.date)}</strong> <span className="muted">({CURRENT.version})</span>
      </p>
      <button className="btn secondary" disabled={state.kind === 'checking'} onClick={check}>
        {state.kind === 'checking' ? 'Sprawdzanie…' : 'Sprawdź aktualizacje'}
      </button>

      {state.kind === 'latest' && <p className="small">Masz najnowszą wersję.</p>}
      {state.kind === 'publishing' && (
        <p className="small">Nowa wersja jest właśnie publikowana — spróbuj ponownie za kilka minut.</p>
      )}
      {state.kind === 'offline' && <p className="small">Brak połączenia z internetem — spróbuj później.</p>}
      {state.kind === 'unsupported' && (
        <p className="small muted">
          Nie udało się sprawdzić. Aktualizacje działają w aplikacji otwartej z ekranu głównego (lub z opublikowanego adresu).
        </p>
      )}
      {state.kind === 'available' && (
        <div className="notice" role="status">
          <p>
            <strong>Dostępna nowa wersja.</strong>
          </p>
          {state.changes.map((r) => (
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
  );
}
