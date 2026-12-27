import { useEffect, useState } from 'react';
import { applyUpdate } from '../core';
import { Dialog, useDialogOpen, useSettled } from './components';

const CALM_MS = 400; // one window may be followed by another, or by a workout just started
const LEAVE_MS = 160; // as long as .window.update.leaving in theme.css
const SPIN_MS = 600; // the app reloads almost at once: without this the arrows would only flicker
const GIVE_UP_MS = 15_000;

/** "A new version is ready". Waits until no other window is open. `onLater`: closed without updating. */
export function UpdateWindow({ onLater }: { onLater: () => void }) {
  const otherOpen = useDialogOpen();
  // Once shown it stays, as from then on the open window is this one.
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (otherOpen || shown) return;
    const id = window.setTimeout(() => setShown(true), CALM_MS);
    return () => window.clearTimeout(id);
  }, [otherOpen, shown]);
  return shown ? <Question onLater={onLater} /> : null;
}

function Question({ onLater }: { onLater: () => void }) {
  const [step, setStep] = useState<'ask' | 'leaving' | 'updating'>('ask');
  // It opens by itself: a tap meant for the screen must not start the update.
  const settled = useSettled();

  useEffect(() => {
    if (step === 'leaving') {
      const id = window.setTimeout(onLater, LEAVE_MS);
      return () => window.clearTimeout(id);
    }
    if (step === 'updating') {
      const start = window.setTimeout(applyUpdate, SPIN_MS);
      // No reload came: give the app back, the mark at Ustawienia stays.
      const giveUp = window.setTimeout(() => setStep('leaving'), GIVE_UP_MS);
      return () => {
        window.clearTimeout(start);
        window.clearTimeout(giveUp);
      };
    }
    // `onLater` is a new function on every render of the app; the timers must not start again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const later = () => settled && step === 'ask' && setStep('leaving');

  return (
    <Dialog label="Dostępna nowa wersja aplikacji" className={step === 'leaving' ? 'window update leaving' : 'window update'} role="alertdialog" onClose={later}>
      <span className={step === 'updating' ? 'update-icon turning' : 'update-icon'}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20 11a8 8 0 0 0-14.3-4L3.5 9.2M3.5 4.5v4.7h4.7M4 13a8 8 0 0 0 14.3 4l2.2-2.2M20.5 19.5v-4.7h-4.7" />
        </svg>
      </span>
      <h2 aria-live="polite">{step === 'updating' ? 'Aktualizuję…' : 'Dostępna nowa wersja aplikacji!'}</h2>
      {step !== 'updating' && (
        <div className="row">
          <button className="btn secondary" disabled={!settled} onClick={later}>
            Później
          </button>
          <button className="btn" disabled={!settled} onClick={() => step === 'ask' && setStep('updating')}>
            Zaktualizuj
          </button>
        </div>
      )}
    </Dialog>
  );
}
