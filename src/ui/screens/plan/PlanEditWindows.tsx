import { useState, type ReactNode } from 'react';
import { checkPlanName, formatNumber, REST_LIMITS, SETS_LIMITS, useNextTarget, type Exercise, type Plan, type PlanItem } from '../../../core';
import { Dialog, formatRest, MiniStepper, TextField, TrashIcon } from '../../components';
import { formatSetTargets, formatTarget } from '../../format';
import { T } from '../../texts';

/** "8–12", "30–45 s" */
export const limits = ({ exercise: e }: { exercise: Exercise }): string => (e.type === 'time' ? T.plan.limitsSeconds(e.lower, e.upper) : `${e.lower}–${e.upper}`);

/** "8–12 powt. · skok 2,5 kg"; a line never breaks inside a part. */
export const limitsAndStep = (e: Exercise): string =>
  T.plan.withStep(e.type === 'time' ? limits({ exercise: e }) : T.plan.limitsReps(limits({ exercise: e })), formatNumber(e.increment));

/** `name` as it is now, maybe not saved yet; „OK” keeps the new one on the page of the plan. */
export function RenamePlan({ planId, name: before, onSave, onClose }: { planId: string; name: string; onSave: (name: string) => void; onClose: () => void }) {
  const [name, setName] = useState(before);
  const [error, setError] = useState<string | null>(null);
  const ready = name.trim() !== '';

  async function save() {
    if (!ready) return;
    const taken = await checkPlanName(name, planId);
    if (taken) setError(taken);
    else onSave(name.trim());
  }

  return (
    // A tap outside does not close it: nothing typed is lost.
    <Dialog label={T.plan.fullName} className="window" tapOutside={false} onClose={onClose}>
      <h2>{T.plan.fullName}</h2>
      <TextField label={T.common.name} value={name} invalid={error !== null} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void save()} />
      {error && (
        <p className="error small" role="alert">
          {error}
        </p>
      )}
      <div className="row">
        <button className="btn secondary cancel" onClick={onClose}>
          {T.common.cancel}
        </button>
        <button className="btn" disabled={!ready} onClick={() => void save()}>
          {T.common.ok}
        </button>
      </div>
    </Dialog>
  );
}

type Values = Pick<PlanItem, 'sets' | 'restSec'>;

/**
 * One exercise of a plan: sets and rest belong to the plan, the limits to the exercise itself.
 * „OK” only gives the values back; the whole plan is saved on its page.
 */
export function PlanItemWindow({
  exercise,
  item,
  onSave,
  onOpenExercise,
  onRemove,
  onClose,
}: {
  exercise: Exercise;
  item: PlanItem;
  onSave: (values: Values) => void;
  /** Only in a plan that exists; what was set here goes along, not to be lost. */
  onOpenExercise?: (values: Values) => void;
  onRemove?: () => void;
  onClose: () => void;
}) {
  const [sets, setSets] = useState(item.sets);
  const [restSec, setRestSec] = useState(item.restSec);

  return (
    <Dialog label={exercise.name} className="window" onClose={onClose}>
      <h2>{exercise.name}</h2>
      <div className="set-rows">
        <div>
          <span>{T.plan.sets}</span>
          <MiniStepper label={T.plan.sets} value={sets} {...SETS_LIMITS} onChange={setSets} />
        </div>
        <div>
          <span>{T.plan.rest}</span>
          <MiniStepper label={T.plan.rest} value={restSec} {...REST_LIMITS} format={formatRest} onChange={setRestSec} />
        </div>
        {onOpenExercise && (
          <button onClick={() => onOpenExercise({ sets, restSec })}>
            <span className="activity-name">
              {T.plan.limits}
              <span className="muted small">{limitsAndStep(exercise)}</span>
            </span>
            <span className="chevron" aria-hidden="true">
              ›
            </span>
          </button>
        )}
      </div>
      {onOpenExercise && <NextTarget exercise={exercise} sets={sets} />}
      <div className="row">
        <button className="btn secondary cancel" onClick={onClose}>
          {T.common.cancel}
        </button>
        <button className="btn" onClick={() => onSave({ sets, restSec })}>
          {T.common.ok}
        </button>
      </div>
      {onRemove && (
        <button className="btn flat with-icon" onClick={onRemove}>
          <TrashIcon />
          {T.plan.takeOut}
        </button>
      )}
    </Dialog>
  );
}

function NextTarget({ exercise, sets }: { exercise: Exercise; sets: number }) {
  const target = useNextTarget(exercise, sets);
  return (
    <p className="muted small hint">
      {T.plan.nextTarget(target && (target.load === null ? formatTarget(exercise.type, target) : formatSetTargets(exercise.type, target.load, target.setValues)))}
      <br />
      {T.plan.limitsShared}
    </p>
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
          {T.common.cancel}
        </button>
        <button className="btn secondary neutral" onClick={onDelete}>
          {T.common.remove}
        </button>
      </div>
    </Dialog>
  );
}

export function DeletePlan({ plan, onDelete, onClose }: { plan: Plan; onDelete: () => void; onClose: () => void }) {
  return (
    <DeleteQuestion title={T.plan.askDelete(T.plan.namedInside(plan.name))} onDelete={onDelete} onClose={onClose}>
      {T.plan.deleted}
      <br />
      <strong>{T.common.noUndo}</strong>
    </DeleteQuestion>
  );
}

/** „Archiwizuj” is the main button, unlike before deleting: it can be undone. */
export function ArchivePlan({ plan, onArchive, onClose }: { plan: Plan; onArchive: () => void; onClose: () => void }) {
  const title = T.plan.askArchive(T.plan.namedInside(plan.name));
  return (
    <Dialog label={title} className="window" role="alertdialog" onClose={onClose}>
      <h2>{title}</h2>
      <p className="muted">
        {T.plan.archived}
      </p>
      <div className="row even">
        <button className="btn secondary cancel" onClick={onClose}>
          {T.common.cancel}
        </button>
        <button className="btn" onClick={onArchive}>
          {T.common.archive}
        </button>
      </div>
    </Dialog>
  );
}
