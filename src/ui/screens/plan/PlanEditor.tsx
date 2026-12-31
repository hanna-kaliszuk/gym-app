import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  archivePlan,
  deletePlan,
  draftChanged,
  draftOf,
  savePlan,
  usableItems,
  useExerciseLibrary,
  usePlanEditor,
  withChange,
  withExercise,
  withMoved,
  withoutExercise,
  type Exercise,
  type Plan,
  type PlanDraft,
  type PlanTime,
} from '../../../core';
import { BackLink, BoxIcon, PlusIcon, TrashIcon } from '../../components';
import { formatWeekdays, planTitle, timeNote, timeSource } from '../../format';
import { useShell, useUnsaved, useWholeScreen } from '../../shell';
import { SwipeRow, useLeavingRow } from '../../SwipeRow';
import { useTitle } from '../../title';
import { ExerciseForm } from '../exercises/ExerciseForm';
import { ExercisePage } from '../exercises/ExercisePage';
import { ChooseExercises, countExercises, LIST_START } from './ChooseExercises';
import { OrderList } from './OrderList';
import { PlanDaysWindow } from './PlanDaysWindow';
import { ArchivePlan, DeletePlan, PlanItemWindow, RenamePlan } from './PlanEditWindows';
import { Arrow, ItemName, OrderButton, planRows } from './PlanItems';

type Items = PlanDraft['items'];
/** A page opened from the plan; what was changed in the plan waits for the way back. */
type Inside = { kind: 'pick' } | { kind: 'new'; name: string } | { kind: 'exercise'; id: string };

/** One plan. Every change waits here for „Zapisz zmiany”, which saves them all at once. */
export function PlanEditor({
  planId,
  backLabel,
  onBack,
}: {
  planId: string;
  /** Where „back” leads. */
  backLabel: string;
  onBack: () => void;
}) {
  const data = usePlanEditor(planId);
  const library = useExerciseLibrary()?.exercises;
  // null = as saved.
  const [draft, setDraft] = useState<PlanDraft | null>(null);
  const [inside, setInside] = useState<Inside | null>(null);
  // Chosen to be added; still there after going back without adding them.
  const [picked, setPicked] = useState<string[]>([]);
  const [place, setPlace] = useState(LIST_START);
  const exercises = useMemo(() => library?.filter((e) => !e.archived), [library]);
  const plan = data?.plan;

  const saved = useMemo(() => plan && exercises && { ...draftOf(plan), items: usableItems(plan.items, exercises) }, [plan, exercises]);
  const now = useMemo(
    () => (draft && exercises ? { ...draft, items: usableItems(draft.items, exercises) } : saved),
    [draft, exercises, saved],
  );
  const changed = !!draft && !!now && !!saved && draftChanged(now, saved);
  // Saved, or put back as it was: the page follows the saved plan again.
  useEffect(() => {
    if (draft && saved && !changed) setDraft(null);
  }, [draft, saved, changed]);
  useUnsaved(changed ? `Zmiany w\u00a0planie „${saved.name}” przepadną.` : null);

  useWholeScreen(inside?.kind === 'pick' || inside?.kind === 'new');

  if (data === undefined || !exercises) return null;
  if (data === null || !now || !saved) return <BackLink onClick={onBack} label={backLabel} />;

  const change = (next: Partial<PlanDraft>) => setDraft((d) => ({ ...(d ?? saved), ...next }));
  const setItems = (next: (items: Items) => Items) => setDraft((d) => ({ ...(d ?? saved), items: next(usableItems((d ?? saved).items, exercises)) }));
  const toPlan = () => setInside(null);

  switch (inside?.kind) {
    case 'exercise':
      return <ExercisePage exerciseId={inside.id} onBack={toPlan} />;
    case 'new':
      return (
        <ExerciseForm
          name={inside.name}
          forPlan
          backLabel="Dodaj ćwiczenia"
          onDone={(id) => {
            setPicked((ids) => [...ids, id]);
            setPlace(LIST_START); // the new one is not hidden by the search
            setInside({ kind: 'pick' });
          }}
          onCancel={() => setInside({ kind: 'pick' })}
        />
      );
    case 'pick': {
      const inPlan = now.items.map((i) => i.exerciseId);
      const chosen = picked.filter((id) => !inPlan.includes(id) && exercises.some((e) => e.id === id));
      return (
        <ChooseExercises
          title="Dodaj ćwiczenia"
          back={planTitle(now.name)}
          onBack={toPlan}
          exercises={exercises}
          inPlan={inPlan}
          chosen={chosen}
          onToggle={(id) => setPicked(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id])}
          onNew={(name) => setInside({ kind: 'new', name })}
          place={place}
          onPlace={setPlace}
          confirm={chosen.length > 0 ? `Dodaj ${countExercises(chosen.length)}` : 'Dodaj'}
          onConfirm={() => {
            setItems((items) => chosen.reduce(withExercise, items));
            setPicked([]);
            setPlace(LIST_START);
            toPlan();
          }}
        />
      );
    }
    default:
      return (
        <PlanPage
          plan={data.plan}
          time={data.time}
          locked={data.locked}
          draft={now}
          changed={changed}
          exercises={exercises}
          backLabel={backLabel}
          onBack={onBack}
          onChange={change}
          onItems={setItems}
          onOpen={setInside}
        />
      );
  }
}

type OpenWindow = 'name' | 'days' | 'delete' | 'archive' | { item: string };

/** Its days and exercises. The name is the title of the screen. */
function PlanPage({
  plan,
  time,
  locked,
  draft,
  changed,
  exercises,
  backLabel,
  onBack,
  onChange,
  onItems,
  onOpen,
}: {
  /** As saved. */
  plan: Plan;
  time: PlanTime;
  /** In a workout now: the order cannot change. */
  locked: boolean;
  /** As shown. */
  draft: PlanDraft;
  changed: boolean;
  exercises: Exercise[];
  backLabel: string;
  onBack: () => void;
  onChange: (change: Partial<PlanDraft>) => void;
  onItems: (change: (items: Items) => Items) => void;
  onOpen: (page: Inside) => void;
}) {
  const [open, setOpen] = useState<OpenWindow | null>(null);
  const [ordering, setOrdering] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { leaving, leave } = useLeavingRow();
  const shell = useShell();
  useTitle(
    planTitle(draft.name),
    useCallback(() => setOpen('name'), []),
  );
  useLayoutEffect(() => window.scrollTo(0, 0), []);
  const rows = useMemo(() => planRows(draft.items, exercises), [draft.items, exercises]);
  const opened = typeof open === 'object' ? rows.find((r) => r.key === open?.item) : undefined;
  const canOrder = ordering && !locked;
  const close = () => setOpen(null);
  const addExercise = () => onOpen({ kind: 'pick' });

  /** Says if it worked; if not, why. */
  async function run(action: () => Promise<void>): Promise<boolean> {
    setError(null);
    setSaving(true); // a double tap must not do it twice
    try {
      await action();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się. Spróbuj jeszcze raz.');
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function save() {
    if (await run(() => savePlan(plan.id, draft))) shell.say('Zmiany zapisane');
  }

  async function leavePage(action: () => Promise<void>) {
    close();
    if (await run(action)) onBack();
  }

  return (
    <>
      <BackLink onClick={() => shell.leave(onBack)} label={backLabel} />
      <div className="plan-page">
        <ul className="list surface-list">
          <li className="tap-row">
            <button onClick={() => setOpen('days')}>
              <span className="activity-name">Dni treningowe</span>
              <span className="activity-time">{formatWeekdays(draft.weekdays)}</span>
              <Arrow />
            </button>
          </li>
          {/* Worked out by the app: nothing to tap. */}
          <li className="tap-row plan-time">
            <span className="activity-name">
              Czas treningu
              {time.workouts > 0 && <span className="muted small">{timeSource(time.workouts)}</span>}
            </span>
            <span className="activity-time">{time.minutes === null ? 'po pierwszym treningu' : timeNote(time)}</span>
          </li>
        </ul>

        <div className="today-head all-head">
          <h2>Ćwiczenia</h2>
          {(canOrder || rows.length > 1) && <OrderButton ordering={canOrder} disabled={locked} onChange={setOrdering} />}
          {!canOrder && rows.length > 0 && (
            <button className="icon-btn" aria-label="Dodaj ćwiczenie" onClick={addExercise}>
              <span>
                <PlusIcon />
              </span>
            </button>
          )}
        </div>
        {rows.length === 0 ? (
          // The one thing to do here, unless something waits to be saved.
          <button className={`btn ${changed ? 'raised' : 'action'} with-icon`} onClick={addExercise}>
            <PlusIcon />
            Dodaj ćwiczenie
          </button>
        ) : canOrder ? (
          <OrderList
            rows={rows}
            onMove={async (from, to) => {
              onItems((items) => withMoved(items, from, to));
              return true;
            }}
          >
            {(row, position) => <ItemName {...row} position={position} />}
          </OrderList>
        ) : (
          <ul className="list surface-list">
            {rows.map((row, i) => (
              // Does not ask: nothing is gone before „Zapisz zmiany”.
              <SwipeRow key={row.key} leaving={row.key === leaving} onDelete={() => remove(row.key)}>
                <button onClick={() => setOpen({ item: row.key })}>
                  <ItemName {...row} position={i} />
                  <Arrow />
                </button>
              </SwipeRow>
            ))}
          </ul>
        )}
        {locked && <p className="muted page-note">Ten plan jest w trakcie treningu. Kolejność zmienisz po jego zakończeniu.</p>}

        {!canOrder && (changed || !locked) && (
          <div className="plan-end">
            {error && (
              <p className="error small" role="alert">
                {error}
              </p>
            )}
            {changed ? (
              <button className="btn action" disabled={saving} onClick={() => void save()}>
                Zapisz zmiany
              </button>
            ) : (
              <>
                <button className="btn flat with-icon" onClick={() => setOpen('delete')}>
                  <TrashIcon />
                  Usuń plan
                </button>
                <button className="btn flat with-icon" onClick={() => setOpen('archive')}>
                  <BoxIcon />
                  Archiwizuj
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {open === 'name' && (
        <RenamePlan
          planId={plan.id}
          name={draft.name}
          onSave={(name) => {
            onChange({ name });
            close();
          }}
          onClose={close}
        />
      )}
      {open === 'days' && (
        <PlanDaysWindow
          weekdays={draft.weekdays}
          onSave={(weekdays) => {
            onChange({ weekdays });
            close();
          }}
          onClose={close}
        />
      )}
      {opened && (
        <PlanItemWindow
          exercise={opened.exercise}
          item={opened.item}
          onSave={(values) => {
            onItems((items) => withChange(items, opened.key, values));
            close();
          }}
          onOpenExercise={(values) => {
            onItems((items) => withChange(items, opened.key, values));
            onOpen({ kind: 'exercise', id: opened.key });
          }}
          onRemove={() => {
            close();
            remove(opened.key);
          }}
          onClose={close}
        />
      )}
      {open === 'delete' && <DeletePlan plan={plan} onDelete={() => void leavePage(() => deletePlan(plan.id))} onClose={close} />}
      {open === 'archive' && <ArchivePlan plan={plan} onArchive={() => void leavePage(() => archivePlan(plan.id))} onClose={close} />}
    </>
  );

  function remove(id: string) {
    leave(id, async () => onItems((items) => withoutExercise(items, id)));
  }
}
