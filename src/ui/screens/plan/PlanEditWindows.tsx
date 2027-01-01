import { useState, type ReactNode } from 'react';
import { checkPlanName, formatNumber, REST_LIMITS, SETS_LIMITS, useNextTarget, type Exercise, type Plan, type PlanItem } from '../../../core';
import { Dialog, formatRest, MiniStepper, TextField, TrashIcon } from '../../components';
import { formatSetTargets, formatTarget, planTitle } from '../../format';

const NB = '\u00a0';

/** "8–12", "30–45 s" */
export const limits = ({ exercise: e }: { exercise: Exercise }): string => `${e.lower}–${e.upper}${e.type === 'time' ? `${NB}s` : ''}`;

/** "8–12 powt. · skok 2,5 kg"; a line never breaks inside a part. */
export const limitsAndStep = (e: Exercise): string =>
  `${limits({ exercise: e })}${e.type === 'time' ? '' : `${NB}powt.`} · skok${NB}${formatNumber(e.increment)}${NB}kg`;

/** "plan Góra", in the middle of a sentence. */
const thePlan = (plan: Plan): string => planTitle(plan.name).replace(/^plan/i, 'plan');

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
    <Dialog label="Nazwa planu" className="window" tapOutside={false} onClose={onClose}>
      <h2>Nazwa planu</h2>
      <TextField label="Nazwa" value={name} invalid={error !== null} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void save()} />
      {error && (
        <p className="error small" role="alert">
          {error}
        </p>
      )}
      <div className="row">
        <button className="btn secondary cancel" onClick={onClose}>
          Anuluj
        </button>
        <button className="btn" disabled={!ready} onClick={() => void save()}>
          OK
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
          <span>Serie</span>
          <MiniStepper label="Serie" value={sets} {...SETS_LIMITS} onChange={setSets} />
        </div>
        <div>
          <span>Przerwa</span>
          <MiniStepper label="Przerwa" value={restSec} {...REST_LIMITS} format={formatRest} onChange={setRestSec} />
        </div>
        {onOpenExercise && (
          <button onClick={() => onOpenExercise({ sets, restSec })}>
            <span className="activity-name">
              Limity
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
          Anuluj
        </button>
        <button className="btn" onClick={() => onSave({ sets, restSec })}>
          OK
        </button>
      </div>
      {onRemove && (
        <button className="btn flat with-icon" onClick={onRemove}>
          <TrashIcon />
          Usuń z planu
        </button>
      )}
    </Dialog>
  );
}

function NextTarget({ exercise, sets }: { exercise: Exercise; sets: number }) {
  const target = useNextTarget(exercise, sets);
  return (
    <p className="muted small hint">
      Następny cel:{' '}
      {target && (target.load === null ? formatTarget(exercise.type, target) : formatSetTargets(exercise.type, target.load, target.setValues))}.
      <br />
      Limity są wspólne dla wszystkich planów.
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
          Anuluj
        </button>
        <button className="btn secondary neutral" onClick={onDelete}>
          Usuń
        </button>
      </div>
    </Dialog>
  );
}

export function DeletePlan({ plan, onDelete, onClose }: { plan: Plan; onDelete: () => void; onClose: () => void }) {
  return (
    <DeleteQuestion title={`Usunąć ${thePlan(plan)}?`} onDelete={onDelete} onClose={onClose}>
      Spowoduje to jego usunięcie na zawsze. Ćwiczenia i{NB}historia treningów nie zmienią{NB}się.
      <br />
      <strong>Tej operacji nie da się cofnąć!</strong>
    </DeleteQuestion>
  );
}

/** „Archiwizuj” is the main button, unlike before deleting: it can be undone. */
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
