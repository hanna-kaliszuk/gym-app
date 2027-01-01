import { useEffect, useRef, useState, type ReactNode } from 'react';
import { errorText } from '../../../core';
import { Dialog } from '../../components';
import { LeaveUnsaved } from '../RemoveFromDay';
import { T } from '../../texts';

/**
 * One thing about the goal, saved by itself. The line under the field has always room for two lines,
 * so that a message there does not move the buttons.
 */
export function GoalFieldWindow({
  title,
  initial,
  hint,
  lost,
  onSave,
  onClose,
  children,
}: {
  title: string;
  initial: string;
  hint?: (value: string) => string | undefined;
  /** What is lost when leaving without saving. */
  lost: string;
  /** Throws with a Polish message. */
  onSave: (value: string) => Promise<void>;
  onClose: () => void;
  children: (field: { value: string; invalid: boolean; onChange: (value: string) => void; onEnter: () => void }) => ReactNode;
}) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const field = useRef<HTMLDivElement>(null);

  const cancel = () => (value.trim() !== initial ? setLeaving(true) : onClose());

  // The cursor goes to what is wrong.
  useEffect(() => {
    if (error) field.current?.querySelector('input')?.focus();
  }, [error]);

  async function save() {
    if (saving) return;
    setSaving(true);
    try {
      await onSave(value);
    } catch (e) {
      setError(errorText(e, T.common.notSaved));
      setSaving(false);
    }
  }

  return (
    // A tap outside does not close it: nothing typed is lost.
    <Dialog label={title} className="window" tapOutside={false} onClose={cancel}>
      <h2>{title}</h2>
      <div className="goal-field" ref={field}>
        {children({
          value,
          invalid: error !== null,
          onChange: (next) => {
            setError(null);
            setValue(next);
          },
          onEnter: () => void save(),
        })}
        <p className={error ? 'error' : 'muted'} role={error ? 'alert' : undefined}>
          {error ?? hint?.(value)}
        </p>
      </div>
      <div className="row even">
        <button className="btn secondary cancel" onClick={cancel}>
          {T.common.cancel}
        </button>
        <button className="btn" disabled={saving} onClick={() => void save()}>
          {T.common.save}
        </button>
      </div>
      {leaving && (
        <LeaveUnsaved onLeave={onClose} onClose={() => setLeaving(false)}>
          {lost}
        </LeaveUnsaved>
      )}
    </Dialog>
  );
}
