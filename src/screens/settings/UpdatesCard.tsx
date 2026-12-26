import { useState } from 'react';
import { changesSince, CURRENT, type Release } from '../../changelog';
import { applyUpdate, checkForUpdate, useUpdateReady } from '../../pwa/serviceWorker';

const DATE = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });
const fmt = (k: string) => {
  const [y, m, d] = k.split('-').map(Number) as [number, number, number];
  return DATE.format(new Date(y, m - 1, d));
};

type State =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'latest' }
  | { kind: 'available'; changes: Release[] }
  | { kind: 'publishing' }
  | { kind: 'offline' }
  | { kind: 'unsupported' };

/**
 * "Sprawdź aktualizacje": compares this app with the published one (its own address only —
 * the app never talks to GitHub or anything else) and offers the new version with its changes.
 */
export function UpdatesCard() {
  const [state, setState] = useState<State>({ kind: 'idle' });
  const ready = useUpdateReady();

  async function check() {
    setState({ kind: 'checking' });
    try {
      // What's new (always from the network) and the new version itself, side by side.
      const [info, result] = await Promise.all([
        fetch('./version.json', { cache: 'no-store' }).then((r) => {
          if (!r.ok) throw new Error(String(r.status));
          return r.json() as Promise<{ version: string; changelog: Release[] }>;
        }),
        checkForUpdate(),
      ]);
      if (result === 'available') {
        setState({ kind: 'available', changes: changesSince(info.changelog, CURRENT.version) });
      } else if (result === 'unsupported') {
        setState({ kind: 'unsupported' });
      } else if (info.version !== CURRENT.version) {
        // Announced, but not fully published yet (the app refuses a half-published version).
        setState({ kind: 'publishing' });
      } else {
        setState({ kind: 'latest' });
      }
    } catch {
      setState({ kind: navigator.onLine ? 'unsupported' : 'offline' });
    }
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
