import { useLayoutEffect, useState } from 'react';
import { dateKey, deleteWorkout, useWorkoutSummary } from '../../../core';
import { CheckIcon } from '../../components';
import { formatResult } from '../../format';
import { SwipeCards } from '../../SwipeCards';
import { DeleteWorkout } from '../DayEditWindows';
import { ExerciseRow, SetsWindow } from '../WorkoutExercises';
import { T } from '../../texts';

/** Records in view at once; more of them are swiped sideways. */
const RECORDS = 4;

/**
 * A workout just finished: that it is saved, its new records and what was done. The sets can be
 * corrected and the whole workout deleted, as later in WorkoutHistory. On a usual phone nothing
 * scrolls down: the exercises that do not fit are on the next cards.
 */
export function WorkoutSummary({ sessionId, onClose }: { sessionId: string; onClose: () => void }) {
  const data = useWorkoutSummary(sessionId);
  const [openId, setOpenId] = useState<string | null>(null);
  const [card, setCard] = useState(0);
  const [recordCard, setRecordCard] = useState(0);
  const [asking, setAsking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);

  // The workout may have been scrolled down; so may this page when it is left.
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    return () => window.scrollTo(0, 0);
  }, []);

  if (data === undefined || (data === null && deleting)) return null;
  const done = (
    <button className="btn action" onClick={onClose}>
      {T.common.done}
    </button>
  );
  if (data === null)
    return (
      <div className="workout-summary">
        <p className="muted">{T.finished.notFound}</p>
        <div className="summary-end">{done}</div>
      </div>
    );

  const { session, totalMin, setCount, planned, exercises } = data;
  const records = exercises.flatMap(({ exercise, bestRecord }) => (bestRecord ? [{ exercise, set: bestRecord }] : []));
  const open = exercises.find((e) => e.exercise.id === openId);

  function remove() {
    setAsking(false);
    setFailed(false);
    setDeleting(true);
    deleteWorkout(session.id).then(onClose, () => {
      setDeleting(false);
      setFailed(true);
    });
  }

  return (
    <div className="workout-summary">
      <div className={`summary-content ${records.length >= RECORDS ? 'many-records' : ''}`} data-fit>
        <section className="summary-card" aria-labelledby="summary-title">
          <div className="summary-head">
            <span className="summary-tick">
              <CheckIcon />
            </span>
            <div>
              <h1 id="summary-title">{T.finished.saved}</h1>
              <p className="summary-plan">{session.planName}</p>
              {session.endedEarly && <p className="summary-early">{T.finished.endedEarly}</p>}
            </div>
          </div>
          <ul className="summary-facts">
            <li>
              <b>{totalMin === null ? '–' : T.units.inMinutes(totalMin)}</b>
              <span className="caps">{T.common.time}</span>
            </li>
            <li>
              <b>{session.endedEarly ? T.common.place(planned.done, planned.all) : setCount}</b>
              <span className="caps">{T.finished.sets}</span>
            </li>
          </ul>
        </section>

        {records.length > 0 && (
          <section aria-labelledby="summary-records">
            <h2 id="summary-records">{records.length === 1 ? T.finished.newRecord : T.finished.newRecords}</h2>
            <SwipeCards
              className="workout-rows new-records"
              items={records}
              fixed={RECORDS}
              card={recordCard}
              onCard={setRecordCard}
              row={({ exercise, set }) => (
                <li key={exercise.id}>
                  <span>{exercise.name}</span>
                  <b>{formatResult(exercise.type, set)}</b>
                </li>
              )}
            />
          </section>
        )}

        {exercises.length > 0 && (
          <section aria-labelledby="summary-exercises">
            <h2 id="summary-exercises">{T.finished.exercises}</h2>
            <SwipeCards
              className="workout-rows"
              items={exercises}
              least={2}
              above={records.map((r) => r.exercise.id).join()}
              card={card}
              onCard={setCard}
              row={(e) => <ExerciseRow key={e.exercise.id} done={e} records={false} onOpen={() => setOpenId(e.exercise.id)} />}
            />
          </section>
        )}
        {failed && (
          <p className="error small" role="alert">
            {T.common.notDeleted}
          </p>
        )}
      </div>

      <div className="summary-end">
        {done}
        <button className="btn flat" onClick={() => setAsking(true)}>
          {T.finished.remove}
        </button>
      </div>

      {open && <SetsWindow key={open.exercise.id} sessionId={session.id} done={open} timesKnown={data.timesKnown} onClose={() => setOpenId(null)} />}
      {asking && (
        <DeleteWorkout workout={{ planName: session.planName, setCount }} date={dateKey(new Date(session.startedAt))} onDelete={remove} onClose={() => setAsking(false)} />
      )}
    </div>
  );
}
