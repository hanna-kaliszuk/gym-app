import { useState, type ReactNode } from 'react';
import { formatNumber, renamePlan, updatePlanItem, type Exercise, type Plan, type PlanEditorData } from '../../../core';
import { Dialog, formatRest, MiniStepper, TextField, TrashIcon } from '../../components';
import { formatSetTargets, formatTarget, planTitle } from '../../format';

export type EditorItem = PlanEditorData['items'][number];

const NB = '\u00a0';

/** "8–12", "30–45 s" */
export const limits = ({ exercise: e }: Pick<EditorItem, 'exercise'>): string => `${e.lower}–${e.upper}${e.type === 'time' ? `${NB}s` : ''}`;

/** "8–12 powt. · skok 2,5 kg"; a line never breaks inside a part. */
export const limitsAndStep = (e: Exercise): string =>
  `${limits({ exercise: e })}${e.type === 'time' ? '' : `${NB}powt.`} · skok${NB}${formatNumber(e.increment)}${NB}kg`;

/** "plan Góra", in the middle of a sentence. */
const thePlan = (plan: Plan): string => planTitle(plan.name).replace(/^plan/i, 'plan');

const message = (e: unknown): string => (e instanceof Error ? e.message : 'Nie udało się zapisać');

function Failure({ children }: { children: string | null }) {
  return (
    children && (
      <p className="error small" role="alert">
        {children}
      </p>
    )
  );
}

export function RenamePlan({ plan, onClose }: { plan: Plan; onClose: () => void }) {
  const [name, setName] = useState(plan.name);
  const [error, setError] = useState<string | null>(null);
  const ready = name.trim() !== '';

  async function save() {
    if (!ready) return;
    try {
      await renamePlan(plan.id, name);
      onClose();
    } catch (e) {
      setError(message(e));
    }
  }

  return (
    // A tap outside does not close it: nothing typed is lost.
    <Dialog label="Nazwa planu" className="window" tapOutside={false} onClose={onClose}>
      <h2>Nazwa planu</h2>
      <TextField label="Nazwa" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void save()} />
      <Failure>{error}</Failure>
      <div className="row">
        <button className="btn secondary cancel" onClick={onClose}>
          Anuluj
        </button>
        <button className="btn" disabled={!ready} onClick={() => void save()}>
          Zapisz
        </button>
      </div>
    </Dialog>
  );
}

/** One exercise of the plan: sets and rest belong to the plan, the limits to the exercise itself. */
export function PlanItemWindow({
  plan,
  item,
  onOpenExercise,
  onRemove,
  onClose,
}: {
  plan: Plan;
  item: EditorItem;
  onOpenExercise: () => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const { exercise, target } = item;
  const [sets, setSets] = useState(item.item.sets);
  const [restSec, setRestSec] = useState(item.item.restSec);
  const [error, setError] = useState<string | null>(null);
  const next = target.load === null ? formatTarget(exercise.type, target) : formatSetTargets(exercise.type, target.load, target.setValues);

  async function saveThen(then: () => void) {
    try {
      if (sets !== item.item.sets || restSec !== item.item.restSec) await updatePlanItem(plan.id, item.index, { sets, restSec });
      then();
    } catch (e) {
      setError(message(e));
    }
  }

  return (
    <Dialog label={exercise.name} className="window" onClose={onClose}>
      <h2>{exercise.name}</h2>
      <div className="set-rows">
        <div>
          <span>Serie</span>
          <MiniStepper label="Serie" value={sets} step={1} min={1} max={20} onChange={setSets} />
        </div>
        <div>
          <span>Przerwa</span>
          <MiniStepper label="Przerwa" value={restSec} step={15} min={0} max={900} format={formatRest} onChange={setRestSec} />
        </div>
        {/* Leads out of the window, so what was set here is saved first. */}
        <button onClick={() => void saveThen(onOpenExercise)}>
          <span className="activity-name">
            Limity
            <span className="muted small">{limitsAndStep(exercise)}</span>
          </span>
          <span className="chevron" aria-hidden="true">
            ›
          </span>
        </button>
      </div>
      <p className="muted small hint">
        Następny cel: {next}.
        <br />
        Limity są wspólne dla wszystkich planów.
      </p>
      <Failure>{error}</Failure>
      <div className="row">
        <button className="btn secondary cancel" onClick={onClose}>
          Anuluj
        </button>
        <button className="btn" onClick={() => void saveThen(onClose)}>
          Zapisz
        </button>
      </div>
      <button className="btn flat with-icon" onClick={onRemove}>
        <TrashIcon />
        Usuń z planu
      </button>
    </Dialog>
  );
}

/** Asks before deleting: „Anuluj” is the main button. */
function DeleteQuestion({ title, onDelete, onClose, children }: { title: string; onDelete: () => void; onClose: () => void; children: ReactNode }) {
  return (
    <Dialog label={title} className="window" role="alertdialog" onClose={onClose}>
      <h2>{title}</h2>
      <p className="muted">{children}</p>
      <div className="row even">
        <button className="btn" onClick={onClose}>
          Anuluj
        </button>
        <button className="btn secondary neutral" onClick={onDelete}>
          Usuń
        </button>
      </div>
    </Dialog>
  );
}

export function RemoveItem({ plan, item, onRemove, onClose }: { plan: Plan; item: EditorItem; onRemove: () => void; onClose: () => void }) {
  return (
    <DeleteQuestion title={`Usunąć ${item.exercise.name} z${NB}planu?`} onDelete={onRemove} onClose={onClose}>
      Zniknie tylko z{NB}planu {planTitle(plan.name).replace(/^plan\s*/i, '') || plan.name}. Ćwiczenie i{NB}jego historia zostają.
    </DeleteQuestion>
  );
}

export function DeletePlan({ plan, onDelete, onClose }: { plan: Plan; onDelete: () => void; onClose: () => void }) {
  return (
    <DeleteQuestion title={`Usunąć ${thePlan(plan)}?`} onDelete={onDelete} onClose={onClose}>
      Zniknie na zawsze{plan.archived ? '' : ', ze wszystkich dni i\u00a0z\u00a0listy planów'}. Ćwiczenia i{NB}historia treningów zostają.{' '}
      <strong>Tego nie da się cofnąć.</strong>
    </DeleteQuestion>
  );
}

/** Can be undone, so archiving itself is the main button. */
export function ArchivePlan({ plan, onArchive, onClose }: { plan: Plan; onArchive: () => void; onClose: () => void }) {
  const title = `Zarchiwizować ${thePlan(plan)}?`;
  return (
    <Dialog label={title} className="window" role="alertdialog" onClose={onClose}>
      <h2>{title}</h2>
      <p className="muted">
        Zniknie ze swoich dni i{NB}z{NB}listy planów. Historia treningów zostaje, a{NB}plan przywrócisz z{NB}Archiwum.
      </p>
      <div className="row even">
        <button className="btn secondary cancel" onClick={onClose}>
          Anuluj
        </button>
        <button className="btn" onClick={onArchive}>
          Archiwizuj
        </button>
      </div>
    </Dialog>
  );
}
