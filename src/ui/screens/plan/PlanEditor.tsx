import { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import { archivePlan, deletePlan, movePlanItem, removePlanItem, usePlanEditor } from '../../../core';
import { BackLink, BoxIcon, formatRest, OrderIcon, PlusIcon, TrashIcon } from '../../components';
import { formatWeekdays, planTitle } from '../../format';
import { SwipeRow, useLeavingRow } from '../../SwipeRow';
import { useTitle } from '../../title';
import { OrderList } from './OrderList';
import { PlanDaysWindow } from './PlanDaysWindow';
import { ArchivePlan, DeletePlan, limits, PlanItemWindow, RemoveItem, RenamePlan, type EditorItem } from './PlanEditWindows';

type OpenWindow = { kind: 'name' | 'days' | 'delete' | 'archive' } | { kind: 'item' | 'remove'; item: EditorItem };

/** The page of one plan: its days and exercises. The name is the title of the screen. */
export function PlanEditor({
  planId,
  backLabel,
  onBack,
  onAddExercise,
  onOpenExercise,
}: {
  planId: string;
  /** Where „back” leads. */
  backLabel: string;
  onBack: () => void;
  onAddExercise: () => void;
  onOpenExercise: (id: string) => void;
}) {
  const data = usePlanEditor(planId);
  const [open, setOpen] = useState<OpenWindow | null>(null);
  const [ordering, setOrdering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { leaving, leave, error: notRemoved } = useLeavingRow();
  useTitle(
    data ? planTitle(data.plan.name) : null,
    useCallback(() => setOpen({ kind: 'name' }), []),
  );
  useLayoutEffect(() => window.scrollTo(0, 0), []);
  const items = data?.items;
  const rows = useMemo(() => items?.map((item) => ({ key: item.exercise.id, name: item.exercise.name, item })) ?? [], [items]);

  if (data === undefined) return null;
  if (data === null || !items) return <BackLink onClick={onBack} label={backLabel} />;
  const { plan, locked } = data;
  const canOrder = ordering && !locked;
  const close = () => setOpen(null);

  /** Says if it worked; if not, why. */
  async function run(action: Promise<void>): Promise<boolean> {
    setError(null);
    try {
      await action;
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się. Spróbuj jeszcze raz.');
      return false;
    }
  }

  async function leavePage(action: Promise<void>) {
    close();
    if (await run(action)) onBack();
  }

  return (
    <>
      <BackLink onClick={onBack} label={backLabel} />
      <div className="plan-page">
        <ul className="list surface-list">
          <li className="tap-row">
            <button onClick={() => setOpen({ kind: 'days' })}>
              <span className="activity-name">Dni treningowe</span>
              <span className="activity-time">{formatWeekdays(plan.weekdays)}</span>
              <Arrow />
            </button>
          </li>
        </ul>

        <div className="today-head all-head">
          <h2>Ćwiczenia</h2>
          {canOrder ? (
            <button className="done-btn" onClick={() => setOrdering(false)}>
              <span>Gotowe</span>
            </button>
          ) : (
            items.length > 0 && (
              <>
                {items.length > 1 && (
                  <button className="icon-btn sort" aria-label="Zmień kolejność" disabled={locked} onClick={() => setOrdering(true)}>
                    <OrderIcon />
                  </button>
                )}
                <button className="icon-btn" aria-label="Dodaj ćwiczenie" onClick={onAddExercise}>
                  <span>
                    <PlusIcon />
                  </span>
                </button>
              </>
            )
          )}
        </div>
        {items.length === 0 ? (
          // The one thing to do on the page of a new plan.
          <button className="btn action with-icon" onClick={onAddExercise}>
            <PlusIcon />
            Dodaj ćwiczenie
          </button>
        ) : canOrder ? (
          <OrderList rows={rows} onMove={(from, to) => run(movePlanItem(plan.id, from, to))}>
            {({ item }, position) => <ItemName item={item} position={position} />}
          </OrderList>
        ) : (
          <ul className="list surface-list">
            {items.map((item, i) => (
              <SwipeRow key={item.exercise.id} leaving={item.exercise.id === leaving} onDelete={() => setOpen({ kind: 'remove', item })}>
                <button onClick={() => setOpen({ kind: 'item', item })}>
                  <ItemName item={item} position={i} />
                  <Arrow />
                </button>
              </SwipeRow>
            ))}
          </ul>
        )}
        {locked && <p className="muted page-note">Ten plan jest w trakcie treningu. Kolejność zmienisz po jego zakończeniu.</p>}
        {error && (
          <p className="error small page-message" role="alert">
            {error}
          </p>
        )}
        {notRemoved}

        {!locked && !canOrder && (
          <div className="plan-end">
            <button className="btn flat with-icon" onClick={() => setOpen({ kind: 'delete' })}>
              <TrashIcon />
              Usuń plan
            </button>
            <button className="btn flat with-icon" onClick={() => setOpen({ kind: 'archive' })}>
              <BoxIcon />
              Archiwizuj
            </button>
          </div>
        )}
      </div>

      {open?.kind === 'name' && <RenamePlan plan={plan} onClose={close} />}
      {open?.kind === 'days' && <PlanDaysWindow plan={plan} time={data.time} onClose={close} />}
      {open?.kind === 'item' && (
        <PlanItemWindow
          plan={plan}
          item={open.item}
          onOpenExercise={() => onOpenExercise(open.item.exercise.id)}
          onRemove={() => setOpen({ kind: 'remove', item: open.item })}
          onClose={close}
        />
      )}
      {open?.kind === 'remove' && (
        <RemoveItem
          plan={plan}
          item={open.item}
          onRemove={() => {
            close();
            leave(open.item.exercise.id, () => removePlanItem(plan.id, open.item.index), 'Nie udało się usunąć. Spróbuj jeszcze raz.');
          }}
          onClose={close}
        />
      )}
      {open?.kind === 'delete' && <DeletePlan plan={plan} onDelete={() => void leavePage(deletePlan(plan.id))} onClose={close} />}
      {open?.kind === 'archive' && <ArchivePlan plan={plan} onArchive={() => void leavePage(archivePlan(plan.id))} onClose={close} />}
    </>
  );
}

/** Number, name and what is planned: "3 × 8–12 · przerwa 2:00". */
function ItemName({ item, position }: { item: EditorItem; position: number }) {
  return (
    <>
      <span className="item-no">{position + 1}</span>
      <span className="activity-name">
        {item.exercise.name}
        <span className="muted small">
          <span>
            {item.item.sets} × {limits(item)}
          </span>{' '}
          · <span>przerwa {formatRest(item.item.restSec)}</span>
        </span>
      </span>
    </>
  );
}

function Arrow() {
  return (
    <span className="chevron" aria-hidden="true">
      ›
    </span>
  );
}
