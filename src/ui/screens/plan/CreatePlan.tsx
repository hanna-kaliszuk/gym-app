import { useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import {
  createPlan,
  plural,
  usableItems,
  useExerciseLibrary,
  withChange,
  withExercise,
  withMoved,
  withoutExercise,
  type Exercise,
  type PlanDraft,
  type PlanItem,
  type Weekday,
} from '../../../core';
import { BackLink } from '../../components';
import { useShell, useUnsaved, useWholeScreen } from '../../shell';
import { useTitle } from '../../title';
import { ExerciseForm } from '../exercises/ExerciseForm';
import { ChooseExercises, LIST_START } from './ChooseExercises';
import { OrderList } from './OrderList';
import { Arrow, ItemName, OrderButton, planRows } from './PlanItems';
import { PlanItemWindow } from './PlanEditWindows';
import { NewPlan } from './PlanWindows';

/** `day` = the day it was opened from. */
export interface NewPlanStart {
  day?: Weekday;
}

type Step = 'name' | 'exercises' | 'sets' | { newExercise: string };

/**
 * Around a page from which a new plan can be made. Its name and days are typed in a window over that
 * page; the next steps take the whole screen. The plan does not exist before „Zapisz plan”.
 */
export function PlanCreator({ creating, onClose, children }: { creating: NewPlanStart | null; onClose: () => void; children: ReactNode }) {
  const [covered, setCovered] = useState(false);
  return (
    <>
      {!(creating && covered) && children}
      {creating && (
        <Steps
          start={creating}
          onCover={setCovered}
          onClose={() => {
            setCovered(false);
            onClose();
          }}
        />
      )}
    </>
  );
}

function Steps({ start, onCover, onClose }: { start: NewPlanStart; onCover: (covered: boolean) => void; onClose: () => void }) {
  const [empty] = useState<PlanDraft>(() => ({ name: '', weekdays: start.day === undefined ? [] : [start.day], items: [] }));
  const [draft, setDraft] = useState(empty);
  const [step, setStep] = useState<Step>('name');
  const [place, setPlace] = useState(LIST_START);
  const shell = useShell();
  const exercises = useExerciseLibrary()?.exercises;

  const name = draft.name.trim();
  const touched = name !== '' || draft.items.length > 0 || draft.weekdays.join() !== empty.weekdays.join();
  useUnsaved(
    !touched ? null : draft.items.length > 0 ? `Plan „${name}” i\u00a0wybrane ćwiczenia przepadną.` : 'To, co wpisujesz, przepadnie.',
  );
  // Each render of the page around gives another onClose, but it does the same.
  const [close] = useState(() => () => shell.leave(onClose));
  useWholeScreen(step === 'name' ? null : close);
  useLayoutEffect(() => {
    if (step !== 'name') window.scrollTo(0, 0);
  }, [step]);

  const library = useMemo(() => exercises?.filter((e) => !e.archived), [exercises]);

  function go(next: Step) {
    onCover(next !== 'name');
    setStep(next);
  }

  if (step === 'name') {
    return <NewPlan draft={draft} onChange={(change) => setDraft((d) => ({ ...d, ...change }))} onNext={() => go('exercises')} onClose={close} />;
  }
  if (!library) return null;
  const items = usableItems(draft.items, library);
  const setItems = (change: (items: PlanItem[]) => PlanItem[]) => setDraft((d) => ({ ...d, items: change(usableItems(d.items, library)) }));
  if (typeof step === 'object') {
    return (
      <ExerciseForm
        name={step.newExercise}
        forPlan
        backLabel="Ćwiczenia"
        onDone={(id) => {
          setItems((items) => withExercise(items, id));
          setPlace(LIST_START); // the new one is not hidden by the search
          go('exercises');
        }}
        onCancel={() => go('exercises')}
      />
    );
  }
  if (step === 'exercises') {
    return (
      <Page title="Ćwiczenia" back="Nazwa i dni" onBack={() => go('name')}>
        <div data-fit>
          <ChooseExercises
            exercises={library}
            chosen={items.map((i) => i.exerciseId)}
            onToggle={(id) => setItems((all) => (all.some((i) => i.exerciseId === id) ? withoutExercise(all, id) : withExercise(all, id)))}
            onNew={(newExercise) => go({ newExercise })}
            place={place}
            onPlace={setPlace}
          />
        </div>
        <div className="summary-end">
          <button className="btn action" disabled={items.length === 0} onClick={() => go('sets')}>
            Dalej{items.length > 0 && `: ${items.length} ${plural(items.length, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')}`}
          </button>
        </div>
      </Page>
    );
  }
  return <Sets draft={{ ...draft, items }} library={library} setItems={setItems} onBack={() => go('exercises')} onSaved={onClose} />;
}

/** The last step: sets, rests and the order, then „Zapisz plan”. */
function Sets({
  draft,
  library,
  setItems,
  onBack,
  onSaved,
}: {
  draft: PlanDraft;
  library: Exercise[];
  setItems: (change: (items: PlanItem[]) => PlanItem[]) => void;
  onBack: () => void;
  onSaved: () => void;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [ordering, setOrdering] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shell = useShell();
  const rows = useMemo(() => planRows(draft.items, library), [draft.items, library]);
  const open = rows.find((r) => r.key === openId);

  async function save() {
    setSaving(true); // a double tap must not save it twice
    setError(null);
    try {
      await createPlan(draft);
      shell.say('Plan zapisany');
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się zapisać. Spróbuj jeszcze raz.');
      setSaving(false);
    }
  }

  return (
    <Page
      title="Serie i przerwy"
      back="Ćwiczenia"
      onBack={onBack}
      action={rows.length > 1 && <OrderButton ordering={ordering} onChange={setOrdering} />}
    >
      {ordering ? (
        <OrderList
          rows={rows}
          onMove={async (from, to) => {
            setItems((items) => withMoved(items, from, to));
            return true;
          }}
        >
          {(row, position) => <ItemName {...row} position={position} />}
        </OrderList>
      ) : (
        <ul className="list surface-list">
          {rows.map((row, i) => (
            <li key={row.key} className="tap-row">
              <button onClick={() => setOpenId(row.key)}>
                <ItemName {...row} position={i} />
                <Arrow />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="summary-end">
        {error && (
          <p className="error small" role="alert">
            {error}
          </p>
        )}
        <button className="btn action" disabled={saving || rows.length === 0} onClick={() => void save()}>
          Zapisz plan
        </button>
      </div>
      {open && (
        <PlanItemWindow
          exercise={open.exercise}
          item={open.item}
          onSave={(change) => {
            setItems((items) => withChange(items, open.key, change));
            setOpenId(null);
          }}
          onClose={() => setOpenId(null)}
        />
      )}
    </Page>
  );
}

function Page({ title, back, onBack, action, children }: { title: string; back: string; onBack: () => void; action?: ReactNode; children: ReactNode }) {
  useTitle(title);
  return (
    <div className="plan-page create-plan">
      <div className="back-row">
        <BackLink onClick={onBack} label={back} />
        {action}
      </div>
      {children}
    </div>
  );
}
