import { useEffect, useState } from 'react';
import { applyUpdate } from '../core';
import { ArrowsIcon, Dialog, useDialogOpen, useSettled } from './components';
import { T } from './texts';

const CALM_MS = 400; // one window may be followed by another, or by a workout just started
const LEAVE_MS = 160; // as long as .window.update.leaving in theme.css
export const SPIN_MS = 600; // the app reloads almost at once: without this the arrows would only flicker
export const GIVE_UP_MS = 15_000;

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
    <Dialog label={T.update.window} className={step === 'leaving' ? 'window update leaving' : 'window update'} role="alertdialog" onClose={later}>
      <span className={step === 'updating' ? 'update-icon turning' : 'update-icon'}>
        <ArrowsIcon />
      </span>
      <h2 aria-live="polite">{step === 'updating' ? T.update.updating : T.update.title}</h2>
      {step !== 'updating' && (
        <div className="row">
          <button className="btn secondary" disabled={!settled} onClick={later}>
            {T.update.later}
          </button>
          <button className="btn update-btn" disabled={!settled} onClick={() => step === 'ask' && setStep('updating')}>
            {T.update.update}
          </button>
        </div>
      )}
    </Dialog>
  );
}
