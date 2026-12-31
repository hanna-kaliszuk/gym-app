import { useState } from 'react';
import { addPlanToDay, checkPlanName, WEEKDAY_NAMES, type Plan, type PlanDraft, type Weekday } from '../../../core';
import { CrossIcon, Dialog, FileIcon, PencilIcon, PlusIcon, WeekdayChips, TextField } from '../../components';
import { formatWeekdays } from '../../format';

export const dayTitle = (day: Weekday): string => WEEKDAY_NAMES[day]!.replace(/^./, (c) => c.toUpperCase());

/** The two ways to a new plan, next to each other. */
function NewPlanTiles({ onNew, onFile }: { onNew: () => void; onFile: () => void }) {
  return (
    <div className="tiles">
      <button onClick={onNew}>
        <PencilIcon />
        Nowy plan
      </button>
      <button onClick={onFile}>
        <FileIcon />
        Z pliku .md
      </button>
    </div>
  );
}

/** The heading of a window in which a tap on a row is the choice: a cross closes it, there is no „Anuluj”. */
export function WindowHead({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <div className="today-head win-head">
      <h2>{title}</h2>
      <button className="icon-btn" aria-label="Zamknij" onClick={onClose}>
        <span>
          <CrossIcon />
        </span>
      </button>
    </div>
  );
}

/** A row that adds this plan or activity to the day. */
export function AddRow({ name, note, onClick }: { name: string; note: string; onClick: () => void }) {
  return (
    <li className="tap-row">
      <button onClick={onClick}>
        <span className="activity-name">
          {name}
          {note && <span className="muted small">{note}</span>}
        </span>
        <span className="row-plus">
          <PlusIcon />
        </span>
      </button>
    </li>
  );
}

/** From the plus at the title: no day is known yet. */
export function AddPlan({ onNew, onFile, onClose }: { onNew: () => void; onFile: () => void; onClose: () => void }) {
  return (
    <Dialog label="Dodaj plan" className="window" onClose={onClose}>
      <h2>Dodaj plan</h2>
      <NewPlanTiles onNew={onNew} onFile={onFile} />
      <button className="btn secondary cancel only" onClick={onClose}>
        Anuluj
      </button>
    </Dialog>
  );
}

/** The plans that are not on this day (`plans`): one of them also on this day (it keeps its other days), or a new one. */
export function PickPlan({
  day,
  plans,
  onNew,
  onFile,
  onClose,
}: {
  day: Weekday;
  plans: Plan[];
  onNew: () => void;
  onFile: () => void;
  onClose: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const title = 'Dodaj plan';

  async function pick(plan: Plan) {
    try {
      await addPlanToDay(plan.id, day);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się zapisać');
    }
  }

  return (
    <Dialog label={title} className="window" onClose={onClose}>
      <WindowHead title={title} onClose={onClose} />
      {plans.length > 0 && (
        <ul className="list surface-list link-list">
          {plans.map((p) => (
            <AddRow
              key={p.id}
              name={p.name}
              note={p.weekdays.length > 0 ? formatWeekdays(p.weekdays) : 'bez dnia'}
              onClick={() => void pick(p)}
            />
          ))}
        </ul>
      )}
      {error && (
        <p className="error small" role="alert">
          {error}
        </p>
      )}
      <NewPlanTiles onNew={onNew} onFile={onFile} />
    </Dialog>
  );
}

/** Name and days of a new plan; they stay in `draft`, nothing is saved here. */
export function NewPlan({
  draft: { name, weekdays },
  onChange,
  onNext,
  onClose,
}: {
  draft: Pick<PlanDraft, 'name' | 'weekdays'>;
  onChange: (change: Partial<PlanDraft>) => void;
  onNext: () => void;
  onClose: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const ready = name.trim() !== '';

  async function next() {
    if (!ready) return;
    const taken = await checkPlanName(name);
    setError(taken);
    if (!taken) onNext();
  }

  return (
    // A tap outside does not close it: nothing typed is lost.
    <Dialog label="Nowy plan" className="window" tapOutside={false} onClose={onClose}>
      <h2>Nowy plan</h2>
      <TextField
        label="Nazwa"
        placeholder="np. Góra"
        value={name}
        invalid={error !== null}
        onChange={(e) => {
          setError(null);
          onChange({ name: e.target.value });
        }}
        onKeyDown={(e) => e.key === 'Enter' && void next()}
      />
      {error && (
        <p className="error small hint" role="alert">
          {error}
        </p>
      )}
      <h3>Dni</h3>
      <WeekdayChips value={weekdays} onChange={(days) => onChange({ weekdays: days })} />
      {/* Its place is kept, so that the window does not jump. */}
      <p className="muted small hint" style={weekdays.length > 0 ? { visibility: 'hidden' } : undefined}>
        Bez dnia będzie tylko na liście planów.
      </p>
      <div className="row">
        <button className="btn secondary cancel" onClick={onClose}>
          Anuluj
        </button>
        <button className="btn" disabled={!ready} onClick={() => void next()}>
          Dalej
        </button>
      </div>
    </Dialog>
  );
}
