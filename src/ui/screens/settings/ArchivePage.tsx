import { useState, type ReactNode } from 'react';
import {
  deleteActivity,
  deleteExercise,
  deletePlan,
  restoreActivity,
  restoreExercise,
  restorePlan,
  useArchivedActivities,
  useArchivedPlans,
  useExerciseLibrary,
  type Activity,
  type Exercise,
  type Plan,
} from '../../../core';
import { Dialog, ListRow, StatusCard } from '../../components';
import { formatWeekdays } from '../../format';
import { DeleteActivity } from '../ActivityWindows';
import { TYPE_LABEL } from '../exercises/ExerciseForm';
import { DeleteExercise } from '../exercises/ExerciseWindows';
import { DeletePlan } from '../plan/PlanEditWindows';

type Picked = { plan?: Plan; exercise?: Exercise; activity?: Activity };

/** Archived plans, exercises and activities: they can come back, or be deleted for good. */
export function ArchivePage() {
  const data = useExerciseLibrary();
  const plans = useArchivedPlans();
  const activities = useArchivedActivities();
  const [picked, setPicked] = useState<Picked | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!data || !plans || !activities) return null;
  const exercises = data.exercises.filter((e) => e.archived);

  function pick(what: Picked | null) {
    setPicked(what);
    setDeleting(false);
  }

  async function run(action: Promise<void>) {
    pick(null);
    setError(null);
    try {
      await action;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się. Spróbuj jeszcze raz.');
    }
  }

  return (
    <>
      {plans.length + exercises.length + activities.length === 0 && (
        <StatusCard title="Archiwum jest puste">Tu trafiają zarchiwizowane plany, ćwiczenia i&nbsp;aktywności.</StatusCard>
      )}
      <Section title="Plany">
        {plans.map((p) => (
          <Row key={p.id} name={p.name} note={formatWeekdays(p.weekdays)} onClick={() => pick({ plan: p })} />
        ))}
      </Section>
      <Section title="Ćwiczenia">
        {exercises.map((e) => (
          <Row key={e.id} name={e.name} note={TYPE_LABEL[e.type]} onClick={() => pick({ exercise: e })} />
        ))}
      </Section>
      <Section title="Aktywności">
        {activities.map((a) => (
          <Row key={a.id} name={a.name} note={formatWeekdays(a.weekdays)} onClick={() => pick({ activity: a })} />
        ))}
      </Section>
      {error && (
        <p className="error small" role="alert">
          {error}
        </p>
      )}
      {picked?.plan &&
        (deleting ? (
          <DeletePlan plan={picked.plan} onDelete={() => void run(deletePlan(picked.plan!.id))} onClose={() => setDeleting(false)} />
        ) : (
          <Restore
            title="Przywrócić plan?"
            name={picked.plan.name}
            onRestore={() => void run(restorePlan(picked.plan!.id))}
            onDelete={() => setDeleting(true)}
            onClose={() => pick(null)}
          >
            {picked.plan.weekdays.length > 0 ? `wróci na swoje dni: ${formatWeekdays(picked.plan.weekdays)}.` : 'wróci na listę planów.'}
          </Restore>
        ))}
      {picked?.exercise &&
        (deleting ? (
          <DeleteExercise
            exercise={picked.exercise}
            onDelete={() => void run(deleteExercise(picked.exercise!.id))}
            onClose={() => setDeleting(false)}
          />
        ) : (
          <Restore
            title="Przywrócić ćwiczenie?"
            name={picked.exercise.name}
            onRestore={() => void run(restoreExercise(picked.exercise!.id))}
            onDelete={() => setDeleting(true)}
            onClose={() => pick(null)}
          >
            wróci na listę ćwiczeń. Do planów dodasz je ręcznie.
          </Restore>
        ))}
      {picked?.activity &&
        (deleting ? (
          <DeleteActivity
            activity={picked.activity}
            onDelete={() => void run(deleteActivity(picked.activity!.id))}
            onClose={() => setDeleting(false)}
          />
        ) : (
          <Restore
            title="Przywrócić aktywność?"
            name={picked.activity.name}
            onRestore={() => void run(restoreActivity(picked.activity!.id))}
            onDelete={() => setDeleting(true)}
            onClose={() => pick(null)}
          >
            wróci na swoje dni: {formatWeekdays(picked.activity.weekdays)}.
          </Restore>
        ))}
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode[] }) {
  if (children.length === 0) return null;
  return (
    <>
      <h2 className="list-title">{title}</h2>
      <ul className="list surface-list link-list">{children}</ul>
    </>
  );
}

function Row({ name, note, onClick }: { name: string; note: string; onClick: () => void }) {
  return (
    <ListRow onClick={onClick}>
      <span className="activity-name">
        {name}
        <span className="muted small">{note}</span>
      </span>
    </ListRow>
  );
}

/** Back to its list, or on to the question about deleting for good. */
function Restore({
  title,
  name,
  onRestore,
  onDelete,
  onClose,
  children,
}: {
  title: string;
  name: string;
  onRestore: () => void;
  onDelete: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog label={title} className="window" onClose={onClose}>
      <h2>{title}</h2>
      <p className="muted">
        <strong>{name}</strong> {children}
      </p>
      <div className="row even">
        <button className="btn secondary cancel" onClick={onClose}>
          Anuluj
        </button>
        <button className="btn" onClick={onRestore}>
          Przywróć
        </button>
      </div>
      <button className="btn quiet" onClick={onDelete}>
        Usuń na zawsze
      </button>
    </Dialog>
  );
}
