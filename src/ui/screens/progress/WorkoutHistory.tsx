import { useState } from 'react';
import {
  dateKey,
  deleteWorkout,
  notInWorkout,
  useChartExercises,
  useWorkoutSummary,
  type Exercise,
} from '../../../core';
import { BackLink, PencilIcon, PlusIcon } from '../../components';
import { DOT_DATE } from '../../format';
import { SwipeCards } from '../../SwipeCards';
import { useTitle } from '../../title';
import { DeleteWorkout } from '../DayEditWindows';
import { RoundButton } from '../DayHistory';
import { ChooseExercise } from '../exercises/ChooseExercise';
import { ExerciseRow, SetsWindow, type Done } from '../WorkoutExercises';
import { WorkoutTimesWindow } from './WorkoutTimesWindow';
import { T } from '../../texts';

/** One finished workout, all on one screen: when, which plan, how long, and what was done. */
export function WorkoutHistory({
  sessionId,
  backLabel,
  onBack,
  openId,
  onOpen,
  card,
  onCard,
  onOpenExercise,
}: {
  sessionId: string;
  backLabel: string;
  onBack: () => void;
  /** Exercise with its window open; null = none. Kept by the screen, to be the same after coming back. */
  openId: string | null;
  onOpen: (exerciseId: string | null) => void;
  /** The card of exercises in view. */
  card: number;
  onCard: (card: number) => void;
  /** Goes to the page of an exercise. */
  onOpenExercise: (exerciseId: string) => void;
}) {
  const data = useWorkoutSummary(sessionId);
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  const [correcting, setCorrecting] = useState(false);
  const [choosing, setChoosing] = useState(false);
  /** Chosen to be added; it is in the workout once its sets are saved. */
  const [added, setAdded] = useState<Done | null>(null);
  const library = useChartExercises();
  useTitle(T.finished.history);

  if (data === undefined) return null;
  if (data === null)
    return (
      <>
        <BackLink onClick={onBack} label={backLabel} />
        <p className="muted">{T.finished.notFound}</p>
      </>
    );
  const { session, timesKnown, totalMin: minutes, setCount, exercises } = data;
  const open = exercises.find((e) => e.exercise.id === openId) ?? (added?.exercise.id === openId ? added : undefined);
  const others = notInWorkout(library ?? [], exercises);

  function remove() {
    setAsking(false);
    deleteWorkout(session.id).then(onBack, () => setFailed(true));
  }

  return (
    <div className="workout-history" data-fit>
      <div className="back-row">
        <BackLink onClick={onBack} label={backLabel} />
        <RoundButton label={T.finished.correctTimes} onClick={() => setCorrecting(true)}>
          <PencilIcon />
        </RoundButton>
      </div>
      <ul className="workout-facts">
        <li>
          <span className="caps">{T.common.date}</span>
          <b>{DOT_DATE.format(session.startedAt)}</b>
        </li>
        <li>
          <span className="caps">{T.finished.plan}</span>
          <b>{session.planName}</b>
        </li>
        <li>
          <span className="caps">{T.common.time}</span>
          {minutes !== null ? <b>{T.units.inMinutes(minutes)}</b> : <span className="muted">{T.finished.unknownTime}</span>}
        </li>
      </ul>
      <section aria-label={T.finished.exercises}>
        <div className="exercises-head">
          <h2>{T.finished.exercises}</h2>
          {others.length > 0 && (
            <RoundButton label={T.finished.addExercise} onClick={() => setChoosing(true)}>
              <PlusIcon />
            </RoundButton>
          )}
        </div>
        {exercises.length > 0 && (
          <SwipeCards
            className="workout-rows"
            items={exercises}
            least={3}
            card={card}
            onCard={onCard}
            row={(done) => <ExerciseRow key={done.exercise.id} done={done} onOpen={() => onOpen(done.exercise.id)} />}
          />
        )}
      </section>
      {failed && (
        <p className="error small" role="alert">
          {T.common.notDeleted}
        </p>
      )}
      <button className="btn flat" onClick={() => setAsking(true)}>
        {T.finished.remove}
      </button>

      {open && <SetsWindow key={open.exercise.id} sessionId={session.id} done={open} timesKnown={timesKnown} onDetails={() => onOpenExercise(open.exercise.id)} onClose={() => onOpen(null)} />}
      {correcting && <WorkoutTimesWindow session={session} minutes={minutes} onClose={() => setCorrecting(false)} />}
      {choosing && (
        <ChooseExercise
          title={T.finished.addExercise}
          exercises={others}
          onChoose={(id) => {
            setChoosing(false);
            setAdded(asAdded(others.find((x) => x.exercise.id === id)!.exercise));
            onOpen(id);
          }}
          onClose={() => setChoosing(false)}
        />
      )}
      {asking && (
        <DeleteWorkout workout={{ planName: session.planName, setCount }} date={dateKey(new Date(session.startedAt))} onDelete={remove} onClose={() => setAsking(false)} />
      )}
    </div>
  );
}

/** Not in the workout yet: one empty row to fill in. */
const asAdded = (exercise: Exercise): Done => ({ exercise, skipped: true, addedLater: true, plannedSets: 1, durationSec: null, bestRecord: null, sets: [] });
