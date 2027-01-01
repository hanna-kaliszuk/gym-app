import type { Exercise, PlanItem } from '../../../core';
import { formatRest, OrderIcon } from '../../components';
import { limits } from './PlanEditWindows';
import { T } from '../../texts';

/** A row of a plan, also one not saved yet. */
export interface PlanRow {
  /** The id of the exercise: each is in a plan once. */
  key: string;
  name: string;
  item: PlanItem;
  exercise: Exercise;
}

export function planRows(items: PlanItem[], exercises: Exercise[]): PlanRow[] {
  const byId = new Map(exercises.map((e) => [e.id, e]));
  return items.flatMap((item) => {
    const exercise = byId.get(item.exerciseId);
    return exercise ? [{ key: exercise.id, name: exercise.name, item, exercise }] : [];
  });
}

/** Number, name and what is planned: "3 × 8–12 · przerwa 2:00". */
export function ItemName({ item, exercise, position }: Pick<PlanRow, 'item' | 'exercise'> & { position: number }) {
  return (
    <>
      <span className="item-no">{position + 1}</span>
      <span className="activity-name">
        {exercise.name}
        <span className="muted small">
          <span>
            {item.sets} × {limits({ exercise })}
          </span>{' '}
          · <span>{T.plan.restOf(formatRest(item.restSec))}</span>
        </span>
      </span>
    </>
  );
}

/** Starts and ends changing the order. */
export function OrderButton({ ordering, disabled, onChange }: { ordering: boolean; disabled?: boolean; onChange: (ordering: boolean) => void }) {
  return ordering ? (
    <button className="done-btn" onClick={() => onChange(false)}>
      <span>{T.common.done}</span>
    </button>
  ) : (
    <button className="icon-btn sort" aria-label={T.plan.changeOrder} disabled={disabled} onClick={() => onChange(true)}>
      <OrderIcon />
    </button>
  );
}

export function Arrow() {
  return (
    <span className="chevron" aria-hidden="true">
      ›
    </span>
  );
}
