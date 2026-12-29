import { useState } from 'react';
import { correctSets, checkSetEntry, dateKey, deleteWorkout, formatDuration, useWorkoutSummary, type SetResult, type WorkoutSummaryView } from '../../../core';
import { BackLink, ChevronIcon, CrossIcon, Dialog, PencilIcon } from '../../components';
import { formatResult, formatSets } from '../../format';
import { SwipeCards } from '../../SwipeCards';
import { useTitle } from '../../title';
import { DeleteWorkout } from '../DayEditWindows';
import { RoundButton } from '../DayHistory';
import { asRow, SetRow, type Row } from './SetRow';

type Done = WorkoutSummaryView['exercises'][number];

const DATE = new Intl.DateTimeFormat('pl-PL', { day: '2-digit', month: '2-digit', year: 'numeric' });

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
  /** Goes to the history of an exercise. */
  onOpenExercise: (exerciseId: string) => void;
}) {
  const data = useWorkoutSummary(sessionId);
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  useTitle('Historia treningu');

  if (data === undefined) return null;
  if (data === null)
    return (
      <>
        <BackLink onClick={onBack} label={backLabel} />
        <p className="muted">Nie znaleziono treningu.</p>
      </>
    );
  const { session, timesKnown, totalSec, setCount, exercises } = data;
  const time = timesKnown && totalSec !== null ? `${Math.round(totalSec / 60)} min` : null;
  const open = exercises.find((e) => e.exercise.id === openId && e.sets.length > 0);

  function remove() {
    setAsking(false);
    deleteWorkout(session.id).then(onBack, () => setFailed(true));
  }

  return (
    <div className="workout-history" data-fit>
      <BackLink onClick={onBack} label={backLabel} />
      <ul className="workout-facts">
        <li>
          <span className="caps">Data</span>
          <b>{DATE.format(session.startedAt)}</b>
        </li>
        <li>
          <span className="caps">Plan</span>
          <b>{session.planName}</b>
        </li>
        <li>
          <span className="caps">Czas</span>
          {time ? <b>{time}</b> : <span className="muted">nieznany</span>}
        </li>
      </ul>
      {exercises.length > 0 && (
        <section aria-label="Ćwiczenia">
          <h2>Ćwiczenia</h2>
          <SwipeCards
            className="workout-rows"
            items={exercises}
            least={3}
            card={card}
            onCard={onCard}
            row={(done) => <ExerciseRow key={done.exercise.id} done={done} onOpen={() => onOpen(done.exercise.id)} />}
          />
        </section>
      )}
      {failed && (
        <p className="error small" role="alert">
          Nie udało się usunąć. Spróbuj jeszcze raz.
        </p>
      )}
      <button className="btn flat" onClick={() => setAsking(true)}>
        Usuń trening
      </button>

      {open && <SetsWindow key={open.exercise.id} done={open} timesKnown={timesKnown} onHistory={() => onOpenExercise(open.exercise.id)} onClose={() => onOpen(null)} />}
      {asking && (
        <DeleteWorkout workout={{ planName: session.planName, setCount }} date={dateKey(new Date(session.startedAt))} onDelete={remove} onClose={() => setAsking(false)} />
      )}
    </div>
  );
}

function ExerciseRow({ done: { exercise, skipped, sets }, onOpen }: { done: Done; onOpen: () => void }) {
  if (sets.length === 0)
    return (
      <li className="left-out">
        <span className="what">
          <b>{exercise.name}</b>
          <span>{skipped ? 'pominięte' : 'bez serii'}</span>
        </span>
      </li>
    );
  return (
    <li>
      <button onClick={onOpen}>
        <span className="what">
          <span className="name">
            <b>{exercise.name}</b>
            {sets.some((s) => s.isRecord) && <span className="record">rekord</span>}
          </span>
          <span>{formatSets(exercise.type, sets.map((s) => s.set))}</span>
        </span>
        <ChevronIcon />
      </button>
    </li>
  );
}

/** The sets of one exercise with their times; the pencil corrects them all at once. */
function SetsWindow({ done, timesKnown, onHistory, onClose }: { done: Done; timesKnown: boolean; onHistory: () => void; onClose: () => void }) {
  const [editing, setEditing] = useState(false);
  const { exercise, durationSec, sets } = done;
  return (
    // While typing, a tap outside does not close it: nothing typed is lost.
    <Dialog label={exercise.name} className="window workouts" tapOutside={!editing} onClose={onClose}>
      <div className="workouts-title">
        <div>
          <h2>{exercise.name}</h2>
          {editing ? <span>Popraw serie</span> : timesKnown && durationSec !== null && <span>{formatDuration(durationSec)}</span>}
        </div>
        {!editing && (
          <div className="round-buttons">
            <RoundButton label="Popraw serie" onClick={() => setEditing(true)}>
              <PencilIcon />
            </RoundButton>
            <RoundButton label="Zamknij" onClick={onClose}>
              <CrossIcon />
            </RoundButton>
          </div>
        )}
      </div>
      {editing ? (
        <Correct done={done} onDone={() => setEditing(false)} />
      ) : (
        <>
          <ul className="workout-rows sets">
            {sets.map(({ set, isRecord, durationSec: length, extra }, i) => {
              const facts = [
                ...(timesKnown && set.restBeforeSec !== null ? [`przerwa ${formatDuration(set.restBeforeSec)}`] : []),
                ...(timesKnown ? [`seria ${formatDuration(length)}`] : []),
                ...(extra ? ['dodatkowa'] : []),
              ];
              return (
                <li key={set.id}>
                  <span className="no">
                    {i + 1}
                    {set.side && ` ${set.side}`}
                  </span>
                  <span className="what">
                    <span className="name">
                      <b>{formatResult(exercise.type, set)}</b>
                      {isRecord && <span className="record">rekord</span>}
                    </span>
                    {facts.length > 0 && <span>{facts.join(' · ')}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
          <button className="add-flat" onClick={onHistory}>
            Historia ćwiczenia
            <span className="row-plus">
              <ChevronIcon />
            </span>
          </button>
        </>
      )}
    </Dialog>
  );
}

function Correct({ done: { exercise, sets }, onDone }: { done: Done; onDone: () => void }) {
  const [rows, setRows] = useState<Row[]>(() => sets.map(({ set }, i) => asRow(set, i)));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    const results: { setId: string; result: SetResult }[] = [];
    for (const [i, r] of rows.entries()) {
      const checked = checkSetEntry(exercise, r.load, r.value);
      if (!checked.ok) return setError(`Seria ${i + 1}: ${checked.error}`);
      const { set } = sets[i]!;
      if (checked.result.load !== set.load || checked.result.value !== set.value) results.push({ setId: set.id, result: checked.result });
    }
    setSaving(true);
    try {
      await correctSets(results);
      onDone();
    } catch {
      setError('Nie udało się zapisać. Spróbuj jeszcze raz.');
      setSaving(false);
    }
  }

  return (
    <>
      <div className={`past-sets fixed ${exercise.unilateral ? 'sides' : ''}`}>
        {rows.map((r, i) => (
          <SetRow
            key={r.key}
            exercise={exercise}
            index={i}
            row={r}
            onChange={(part) => {
              setError(null);
              setRows(rows.map((x) => (x.key === r.key ? { ...x, ...part } : x)));
            }}
          />
        ))}
      </div>
      {error && (
        <p className="error small hint" role="alert">
          {error}
        </p>
      )}
      <div className="row even">
        <button className="btn secondary cancel" onClick={onDone}>
          Anuluj
        </button>
        <button className="btn" disabled={saving} onClick={() => void save()}>
          Zapisz
        </button>
      </div>
    </>
  );
}
