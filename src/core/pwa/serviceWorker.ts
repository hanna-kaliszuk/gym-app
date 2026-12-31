import { useSyncExternalStore } from 'react';

/*
 * Offline support. The service worker (generated at build time, see build/pwa.ts) keeps a
 * copy of the app so it opens without internet. A new version is downloaded in the background
 * and waits; the app shows "Zaktualizuj" and switches only when the user taps it — never in
 * the middle of something. Data is not touched by updates (it lives in IndexedDB).
 */

let waiting: ServiceWorker | null = null;
let registration: ServiceWorkerRegistration | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator)) return;
  let userRequestedUpdate = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Reload only for an update the user asked for (not on the very first install).
    if (userRequestedUpdate) location.reload();
  });
  updateRequester = () => {
    userRequestedUpdate = true;
    waiting?.postMessage('skip-waiting');
  };

  void navigator.serviceWorker
    .register('./sw.js')
    .then((reg) => {
      registration = reg;
      const check = () => {
        if (reg.waiting && navigator.serviceWorker.controller) {
          waiting = reg.waiting;
          notify();
        }
      };
      check();
      reg.addEventListener('updatefound', () => {
        // The very first version is not an update, also when a slow phone still calls it waiting.
        if (!reg.active) return;
        const w = reg.installing;
        w?.addEventListener('statechange', () => w.state === 'installed' && check());
      });
      // Look for a new version whenever the app comes back to the foreground (fails quietly offline).
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
    })
    .catch(() => {
      /* e.g. private mode — the app still works online */
    });
}

let updateRequester: () => void = () => {};

export function applyUpdate(): void {
  updateRequester();
}

export function useUpdateReady(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => waiting !== null,
  );
}

export type UpdateCheck = 'available' | 'latest' | 'unsupported';

/**
 * "Sprawdź aktualizacje": asks for the published service worker now and waits until a new
 * version (if any) has been downloaded. Rejects when offline.
 */
export async function checkForUpdate(): Promise<UpdateCheck> {
  const reg = registration;
  if (!reg) return 'unsupported';
  await reg.update();
  const installing = reg.installing;
  if (installing) {
    await new Promise<void>((resolve) => {
      const done = () => {
        if (installing.state === 'installed' || installing.state === 'redundant' || installing.state === 'activated') {
          installing.removeEventListener('statechange', done);
          resolve();
        }
      };
      installing.addEventListener('statechange', done);
      done();
    });
  }
  if (reg.waiting && navigator.serviceWorker.controller) {
    waiting = reg.waiting;
    notify();
    return 'available';
  }
  return 'latest';
}
