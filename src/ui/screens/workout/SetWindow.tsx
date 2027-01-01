import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { checkSetEntry, parseNumber, setEntryRules, valueChoices, type Exercise, type SetResult } from '../../../core';
import { Dialog, PencilIcon, useSettled } from '../../components';
import { LoadField, loadLabel, loadText } from './LoadField';
import { ValueRow } from './ValueRow';
import { T } from '../../texts';

/**
 * One set in a window at the bottom of a workout: saving the one just done, or correcting a saved
 * one. Its main button lies exactly where the main button of the workout is. Mount it with a key of
 * the set: what was typed lives as long as the window.
 */
export function SetWindow({
  label,
  note,
  exercise,
  initial,
  goal,
  measured = false,
  loadOpen = false,
  onLoadChange,
  submitLabel,
  onSubmit,
  cancelLabel,
  onCancel,
}: {
  /** The name of the window for a screen reader. */
  label: string;
  /** Next to the name of the exercise: which set it is. */
  note: string;
  exercise: Exercise;
  initial: SetResult;
  /** The target; it follows the load, and is picked until the user picks a result. */
  goal?: number;
  /** `initial.value` is already the result (from the clock): shown, not entered. */
  measured?: boolean;
  /** The field of the load from the start, not under a pencil. */
  loadOpen?: boolean;
  onLoadChange?: (load: number | null) => void;
  submitLabel: string;
  onSubmit: (r: SetResult) => void;
  cancelLabel: string;
  onCancel: () => void;
}) {
  const rules = setEntryRules(exercise);
  const [load, setLoad] = useState(loadText(initial.load));
  const [open, setOpen] = useState(loadOpen || initial.load === null);
  const [entered, setEntered] = useState<string | null>(null);
  const suggested = measured ? initial.value : (goal ?? initial.value);
  const value = entered ?? String(suggested);
  // Fixed for this set: the row must not change while a result is being entered.
  const [numbers] = useState(() => valueChoices(exercise, initial.value, rules.valueStep));
  const [error, setError] = useState<{ field: 'load' | 'value'; text: string } | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const settled = useSettled();

  function submit() {
    const checked = checkSetEntry(exercise, load, value);
    if (checked.ok) {
      onSubmit(checked.result);
      return;
    }
    // At once: only focusing within the tap itself lets iOS open the keyboard.
    flushSync(() => {
      setError({ field: checked.field, text: checked.error });
      if (checked.field === 'load') setOpen(true);
    });
    card.current?.querySelector<HTMLInputElement>('input[aria-invalid="true"]')?.focus();
  }

  const name = loadLabel(exercise);
  const noLoad = rules.loadOptional && !parseNumber(load);
const goalNote = goal !== undefined && <span className="caps">{T.workout.targetOf(rules.valueKind === 'seconds' ? T.units.inSeconds(goal) : `${goal}`)}</span>;
  // In the line of the field's name, so that nothing moves.
  const problem = (field: 'load' | 'value') =>
    error?.field === field && (
      <span className="error" role="alert">
        {error.text}
      </span>
    );

  return (
    <Dialog label={label} className="sheet solo" tapOutside={loadOpen} onClose={onCancel}>
      <h2>
        {exercise.name} <span className="caps">{note}</span>
      </h2>
      <div className="sheet-scroll">
        <div className="sheet-card set-window" ref={card}>
          <div>
            {open ? (
              <>
                <div className="entry-line">
                  <span>{name}</span>
                  {problem('load') || (exercise.unilateral && <span className="caps">{T.workout.perSide}</span>)}
                </div>
                <LoadField
                  exercise={exercise}
                  between
                  value={load}
                  onChange={(text) => {
                    setLoad(text);
                    onLoadChange?.(parseNumber(text));
                    setError(null);
                  }}
                  onSubmit={submit}
                  invalid={error?.field === 'load'}
                />
              </>
            ) : (
              <div className="entry-line load-line">
                <span>
                  {name} <strong>{noLoad ? T.workout.noLoad : T.units.inKg(load)}</strong>
                </span>
                <button type="button" className="link" aria-label={(noLoad ? T.workout.addLoad : T.workout.changeLoad)(name.toLowerCase())} onClick={() => setOpen(true)}>
                  <PencilIcon />
                </button>
              </div>
            )}
          </div>
          <div>
            {measured ? (
              <div className="entry-line">
                <span>
                  {T.workout.setTime} <strong>{T.units.inSeconds(initial.value)}</strong>
                </span>
                {goalNote}
              </div>
            ) : (
              <ValueRow
                label={rules.valueKind === 'seconds' ? T.workout.seconds : T.workout.reps}
                aside={problem('value') || goalNote}
                numbers={numbers}
                start={suggested}
                value={value}
                onChange={(text) => {
                  setEntered(text);
                  setError(null);
                }}
                onSubmit={submit}
                invalid={error?.field === 'value'}
              />
            )}
          </div>
        </div>
      </div>
      <button className="btn action big" disabled={!settled} onClick={submit}>
        {submitLabel}
      </button>
      <button className="btn raised low" onClick={onCancel}>
        {cancelLabel}
      </button>
    </Dialog>
  );
}
