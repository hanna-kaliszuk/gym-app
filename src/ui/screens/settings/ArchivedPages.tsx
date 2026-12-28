import { useState, type ReactNode } from 'react';
import {
  deleteActivity,
  deleteExercise,
  deletePlan,
  plural,
  restoreActivity,
  restoreExercise,
  restorePlan,
  useActivityDone,
  useExerciseProgress,
  usePlanEditor,
  usePlanWorkouts,
  type Activity,
  type Exercise,
  type Plan,
} from '../../../core';
import { BackLink, Dialog, formatRest, TrashIcon } from '../../components';
import { formatResult, formatSets, formatWeekdays, planTitle, SHORT_DATE } from '../../format';
import { useTitle } from '../../title';
import { DeleteActivity } from '../ActivityWindows';
import { TYPE_LABEL } from '../exercises/ExerciseForm';
import { DeleteExercise } from '../exercises/ExerciseWindows';
import { DeletePlan, limits, limitsAndStep } from '../plan/PlanEditWindows';

type PageProps = { onBack: () => void };

export function ArchivedExercise({ exercise, onBack }: { exercise: Exercise } & PageProps) {
  const data = useExerciseProgress(exercise.id);
  const last = data?.history[0];
  return (
    <ArchivedPage
      name={exercise.name}
      loaded={!!data}
      restore={{
        title: 'Przywrócić ćwiczenie?',
        text: 'wróci jedynie do listy ćwiczeń. Jeżeli chcesz dodać je do jakiegoś planu, musisz zrobić to ręcznie.',
        run: () => restoreExercise(exercise.id),
      }}
      remove={() => deleteExercise(exercise.id)}
      question={(window) => <DeleteExercise exercise={exercise} {...window} />}
      onBack={onBack}
    >
      {data?.best && (
        <section className="record-card">
          <h2>Rekord</h2>
          <strong>{formatResult(exercise.type, data.best)}</strong>
          <span>{SHORT_DATE.format(data.best.endedAt)}</span>
        </section>
      )}
      <Facts
        rows={[
          last && ['Ostatni trening', day(last.date)],
          last && ['Ostatnie serie', whole(formatSets(exercise.type, last.sets.map((s) => s.set)))],
          ['Liczba treningów', data?.history.length],
          ['Typ', TYPE_LABEL[exercise.type]],
          ['Limity', whole(limitsAndStep(exercise))],
        ]}
      />
    </ArchivedPage>
  );
}

export function ArchivedPlan({ plan, onBack }: { plan: Plan } & PageProps) {
  const data = usePlanEditor(plan.id);
  const workouts = usePlanWorkouts(plan.id);
  const days = formatWeekdays(plan.weekdays);
  return (
    <ArchivedPage
      name={plan.name}
      title={planTitle(plan.name)}
      loaded={!!data && !!workouts}
      restore={{
        title: 'Przywrócić plan?',
        text: plan.weekdays.length > 0 ? `wróci na listę planów i\u00a0na swoje dni: ${days}.` : 'wróci na listę planów, bez dnia.',
        run: () => restorePlan(plan.id),
      }}
      remove={() => deletePlan(plan.id)}
      question={(window) => <DeletePlan plan={plan} {...window} />}
      onBack={onBack}
    >
      <Facts
        rows={[
          ['Dni', days],
          workouts?.lastAt != null && ['Ostatni trening', day(workouts.lastAt)],
          ['Liczba treningów', workouts?.count],
        ]}
      />
      {data && data.items.length > 0 && (
        <>
          <h2 className="list-title">Ćwiczenia</h2>
          <ul className="list surface-list still">
            {data.items.map(({ item, exercise }) => (
              <li key={exercise.id}>
                <span className="activity-name">
                  {exercise.name}
                  <span className="muted small">
                    {item.sets} × {limits({ exercise })} · przerwa {formatRest(item.restSec)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </ArchivedPage>
  );
}

export function ArchivedActivity({ activity, onBack }: { activity: Activity } & PageProps) {
  const done = useActivityDone(activity.id);
  const days = formatWeekdays(activity.weekdays);
  return (
    <ArchivedPage
      name={activity.name}
      loaded={!!done}
      restore={{ title: 'Przywrócić aktywność?', text: `wróci na swoje dni: ${days}.`, run: () => restoreActivity(activity.id) }}
      remove={() => deleteActivity(activity.id)}
      question={(window) => <DeleteActivity activity={activity} {...window} />}
      onBack={onBack}
    >
      <Facts
        rows={[
          ['Dni', days],
          activity.durationMin !== undefined && ['Czas', `${activity.durationMin} min`],
          // At noon: the same day in every time zone the phone may be in.
          done?.lastOn != null && ['Ostatnio zrobiona', day(new Date(`${done.lastOn}T12:00`))],
          ['Zrobiona', done && `${done.count} ${plural(done.count, 'raz', 'razy', 'razy')}`],
        ]}
      />
    </ArchivedPage>
  );
}

/** A line breaks only after a comma or „·”: never in the middle of a date or a result. */
const whole = (text: string): string => text.replace(/([^,·]) /g, '$1\u00a0');
const day = (at: number | Date): string => whole(SHORT_DATE.format(at));

type Fact = [name: string, value: ReactNode];

/** What it is on the left, in bold; how it is now on the right, in small capitals. */
function Facts({ rows }: { rows: (Fact | false | undefined)[] }) {
  return (
    <ul className="list surface-list facts">
      {rows.map(
        (row) =>
          row && (
            <li key={row[0]}>
              <strong>{row[0]}</strong> <span>{row[1]}</span>
            </li>
          ),
      )}
    </ul>
  );
}

/** The page of one archived thing. Both buttons at its end ask first. */
function ArchivedPage({
  name,
  title = name,
  loaded,
  restore,
  remove,
  question,
  onBack,
  children,
}: {
  name: string;
  title?: string;
  /** Nothing is shown before that, so the page does not jump. */
  loaded: boolean;
  restore: { title: string; text: string; run: () => Promise<void> };
  remove: () => Promise<void>;
  /** The window that asks before deleting. */
  question: (window: { onDelete: () => void; onClose: () => void }) => ReactNode;
  onBack: () => void;
  children: ReactNode;
}) {
  const [asking, setAsking] = useState<'restore' | 'delete' | null>(null);
  const [error, setError] = useState<string | null>(null);
  useTitle(title);
  const close = () => setAsking(null);

  async function run(action: () => Promise<void>) {
    close();
    setError(null);
    try {
      await action();
      onBack();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się. Spróbuj jeszcze raz.');
    }
  }

  return (
    <>
      <BackLink onClick={onBack} label="Archiwum" />
      {loaded && (
        <div className="archived">
          {children}
          {error && (
            <p className="error small page-message" role="alert">
              {error}
            </p>
          )}
          <div className="plan-end">
            <button className="btn flat with-icon" onClick={() => setAsking('delete')}>
              <TrashIcon />
              Usuń
            </button>
            <button className="btn action" onClick={() => setAsking('restore')}>
              Przywróć
            </button>
          </div>
        </div>
      )}
      {asking === 'delete' && question({ onDelete: () => void run(remove), onClose: close })}
      {asking === 'restore' && (
        <Dialog label={restore.title} className="window" role="alertdialog" onClose={close}>
          <h2>{restore.title}</h2>
          <p className="muted">
            <strong>{name}</strong> {restore.text}
          </p>
          <div className="row even">
            <button className="btn secondary cancel" onClick={close}>
              Anuluj
            </button>
            <button className="btn" onClick={() => void run(restore.run)}>
              Przywróć
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
