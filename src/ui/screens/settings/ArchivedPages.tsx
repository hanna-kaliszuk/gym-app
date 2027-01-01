import { useState, type ReactNode } from 'react';
import {
  deleteActivity,
  deleteExercise,
  deletePlan,
  errorText,
  useActivityDone,
  useExerciseProgress,
  usePlanEditor,
  usePlanWorkouts,
  type Activity,
  type Exercise,
  type Plan,
} from '../../../core';
import { BackLink, formatRest, TrashIcon } from '../../components';
import { formatResult, formatSets, formatWeekdays, planTitle, SHORT_DATE } from '../../format';
import { useTitle } from '../../title';
import { DeleteActivity } from '../ActivityWindows';
import { TYPE_LABEL } from '../exercises/ExerciseForm';
import { DeleteExercise } from '../exercises/ExerciseWindows';
import { DeletePlan, limits, limitsAndStep } from '../plan/PlanEditWindows';
import { RestoreQuestion, restoringActivity, restoringExercise, restoringPlan, type Restoring } from './restoring';
import { T } from '../../texts';

type PageProps = { onBack: () => void };

export function ArchivedExercise({ exercise, onBack }: { exercise: Exercise } & PageProps) {
  const data = useExerciseProgress(exercise.id);
  const last = data?.history[0];
  return (
    <ArchivedPage
      loaded={!!data}
      restore={restoringExercise(exercise)}
      remove={() => deleteExercise(exercise.id)}
      question={(window) => <DeleteExercise exercise={exercise} {...window} />}
      onBack={onBack}
    >
      {data?.best && (
        <section className="record-card">
          <h2>{T.archive.record}</h2>
          <strong>{formatResult(exercise.type, data.best)}</strong>
          <span>{SHORT_DATE.format(data.best.endedAt)}</span>
        </section>
      )}
      <Facts
        rows={[
          last && [T.archive.lastWorkout, day(last.date)],
          last && [T.archive.lastSets, whole(formatSets(exercise.type, last.sets.map((s) => s.set)))],
          [T.archive.workoutCount, data?.history.length],
          [T.exercise.type, TYPE_LABEL[exercise.type]],
          [T.plan.limits, whole(limitsAndStep(exercise))],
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
      title={planTitle(plan.name)}
      loaded={!!data && !!workouts}
      restore={restoringPlan(plan)}
      remove={() => deletePlan(plan.id)}
      question={(window) => <DeletePlan plan={plan} {...window} />}
      onBack={onBack}
    >
      <Facts
        rows={[
          [T.common.days, days],
          workouts?.lastAt != null && [T.archive.lastWorkout, day(workouts.lastAt)],
          [T.archive.workoutCount, workouts?.count],
        ]}
      />
      {data && data.items.length > 0 && (
        <>
          <h2 className="list-title">{T.archive.exercises}</h2>
          <ul className="list surface-list still">
            {data.items.map(({ item, exercise }) => (
              <li key={exercise.id}>
                <span className="activity-name">
                  {exercise.name}
                  <span className="muted small">
                    {T.archive.planItem(item.sets, limits({ exercise }), formatRest(item.restSec))}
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
      loaded={!!done}
      restore={restoringActivity(activity)}
      remove={() => deleteActivity(activity.id)}
      question={(window) => <DeleteActivity activity={activity} {...window} />}
      onBack={onBack}
    >
      <Facts
        rows={[
          [T.common.days, days],
          activity.durationMin !== undefined && [T.exercise.types.time, T.units.inMinutes(activity.durationMin)],
          // At noon: the same day in every time zone the phone may be in.
          done?.lastOn != null && [T.archive.lastDone, day(new Date(`${done.lastOn}T12:00`))],
          [T.archive.done, done && T.archive.times(done.count)],
        ]}
      />
    </ArchivedPage>
  );
}

/** A line breaks only after a comma or „·”: never in the middle of a date or a result. */
export const whole = (text: string): string => text.replace(/([^,·]) /g, '$1\u00a0');
const day = (at: number | Date): string => whole(SHORT_DATE.format(at));

type Fact = [name: string, value: ReactNode];

/** What it is on the left, in bold; how it is now on the right, in small capitals. */
export function Facts({ rows }: { rows: (Fact | false | undefined)[] }) {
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

/** The page of one archived thing. The buttons at its end ask first; a goal has no `restore`. */
export function ArchivedPage({
  title,
  back = T.archive.title,
  loaded,
  restore,
  remove,
  question,
  onBack,
  children,
}: {
  /** If not just the name of what comes back. */
  title?: string;
  /** The list it was opened from. */
  back?: string;
  /** Nothing is shown before that, so the page does not jump. */
  loaded: boolean;
  restore?: Restoring;
  remove: () => Promise<void>;
  /** The window that asks before deleting. */
  question: (window: { onDelete: () => void; onClose: () => void }) => ReactNode;
  onBack: () => void;
  children: ReactNode;
}) {
  const [asking, setAsking] = useState<'restore' | 'delete' | null>(null);
  const [error, setError] = useState<string | null>(null);
  useTitle(title ?? restore?.name ?? null);
  const close = () => setAsking(null);

  async function run(action: () => Promise<void>) {
    close();
    setError(null);
    try {
      await action();
      onBack();
    } catch (e) {
      setError(errorText(e, T.common.failed));
    }
  }

  return (
    <>
      <BackLink onClick={onBack} label={back} />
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
              {T.common.remove}
            </button>
            {restore && (
              <button className="btn action" onClick={() => setAsking('restore')}>
                {T.common.restore}
              </button>
            )}
          </div>
        </div>
      )}
      {asking === 'delete' && question({ onDelete: () => void run(remove), onClose: close })}
      {asking === 'restore' && restore && <RestoreQuestion what={restore} onRestore={() => void run(restore.run)} onClose={close} />}
    </>
  );
}
