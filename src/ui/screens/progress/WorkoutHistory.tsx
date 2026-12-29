import { useState } from 'react';
import { changeSets, checkSetEntry, dateKey, deleteSet, deleteWorkout, formatDuration, sideOfSet, useWorkoutSummary, type SetResult, type WorkoutSummaryView } from '../../../core';
import { BackLink, ChevronIcon, CrossIcon, Dialog, PencilIcon, PlusIcon } from '../../components';
import { DOT_DATE, formatResult, formatSets } from '../../format';
import { SwipeCards } from '../../SwipeCards';
import { useTitle } from '../../title';
import { DeleteWorkout } from '../DayEditWindows';
import { RoundButton } from '../DayHistory';
import { RemoveFromDay } from '../RemoveFromDay';
import { asRow, SetRow, type Row } from './SetRow';

type Done = WorkoutSummaryView['exercises'][number];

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
  const open = exercises.find((e) => e.exercise.id === openId);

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
          <b>{DOT_DATE.format(session.startedAt)}</b>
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

      {open && <SetsWindow key={open.exercise.id} sessionId={session.id} done={open} timesKnown={timesKnown} onHistory={() => onOpenExercise(open.exercise.id)} onClose={() => onOpen(null)} />}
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
        <button aria-label={`${exercise.name}, ${skipped ? 'pominięte' : 'bez serii'}: dodaj serie`} onClick={onOpen}>
          <span className="what">
            <b>{exercise.name}</b>
            <span>{skipped ? 'pominięte' : 'bez serii'}</span>
          </span>
          <PlusIcon />
        </button>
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

/** The sets of one exercise with their times; the pencil corrects them all at once and adds new ones. */
function SetsWindow({
  sessionId,
  done,
  timesKnown,
  onHistory,
  onClose,
}: {
  sessionId: string;
  done: Done;
  timesKnown: boolean;
  onHistory: () => void;
  onClose: () => void;
}) {
  const { exercise, durationSec, sets } = done;
  const [pencil, setPencil] = useState(false);
  // Left out: there is nothing to show, only something to add.
  const none = sets.length === 0;
  const editing = pencil || none;
  return (
    // While typing, a tap outside does not close it: nothing typed is lost.
    <Dialog label={exercise.name} className="window workouts" tapOutside={!editing} onClose={onClose}>
      <div className="workouts-title">
        <div>
          <h2>{exercise.name}</h2>
          {editing ? <span>{none ? 'Dodaj serie' : 'Popraw serie'}</span> : timesKnown && durationSec !== null && <span>{formatDuration(durationSec)}</span>}
        </div>
        {!editing && (
          <div className="round-buttons">
            <RoundButton label="Popraw serie" onClick={() => setPencil(true)}>
              <PencilIcon />
            </RoundButton>
            <RoundButton label="Zamknij" onClick={onClose}>
              <CrossIcon />
            </RoundButton>
          </div>
        )}
      </div>
      {editing ? (
        <Correct sessionId={sessionId} done={done} onSaved={() => setPencil(false)} onEmpty={onClose} onCancel={none ? onClose : () => setPencil(false)} />
      ) : (
        <>
          <ul className="workout-rows sets">
            {sets.map(({ set, isRecord, durationSec: length, extra }, i) => {
              const facts = [
                ...(timesKnown && set.restBeforeSec !== null ? [`przerwa ${formatDuration(set.restBeforeSec)}`] : []),
                ...(timesKnown && length !== null ? [`seria ${formatDuration(length)}`] : []),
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

function Correct({
  sessionId,
  done: { exercise, sets },
  onSaved,
  onEmpty,
  onCancel,
}: {
  sessionId: string;
  done: Done;
  onSaved: () => void;
  /** The last set was deleted. */
  onEmpty: () => void;
  onCancel: () => void;
}) {
  // The saved sets, in their order, and after them the new ones. A new one is taken off at once, a saved one after a question.
  const [saved, setSaved] = useState(sets);
  const [rows, setRows] = useState<Row[]>(() => (saved.length > 0 ? saved.map(({ set }, i) => asRow(set, i)) : [asRow(null, 0)]));
  const removable = saved.length > 0 || rows.length > 1;
  /** Place of the saved set to delete, from 0. */
  const [asking, setAsking] = useState<number | null>(null);
  // As the core will count it: a deleted set does not move the sides of the others.
  const newFrom = Math.max(-1, ...saved.map(({ set }) => set.idx)) + 1;
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function remove(i: number) {
    setAsking(null);
    setError(null);
    try {
      await deleteSet(saved[i]!.set.id);
    } catch {
      return setError('Nie udało się usunąć. Spróbuj jeszcze raz.');
    }
    if (rows.length === 1) return onEmpty();
    // What is typed in the other rows stays.
    setSaved(saved.filter((_, n) => n !== i));
    setRows(rows.filter((_, n) => n !== i));
  }

  async function save() {
    const corrected: { setId: string; result: SetResult }[] = [];
    const added: SetResult[] = [];
    for (const [i, r] of rows.entries()) {
      const checked = checkSetEntry(exercise, r.load, r.value);
      if (!checked.ok) return setError(`Seria ${i + 1}: ${checked.error}`);
      const set = saved[i]?.set;
      if (!set) added.push(checked.result);
      else if (checked.result.load !== set.load || checked.result.value !== set.value) corrected.push({ setId: set.id, result: checked.result });
    }
    setSaving(true);
    try {
      await changeSets(sessionId, exercise.id, { corrected, added });
      onSaved();
    } catch {
      setError('Nie udało się zapisać. Spróbuj jeszcze raz.');
      setSaving(false);
    }
  }

  return (
    <>
      <div className={`past-sets ${removable ? '' : 'fixed'} ${exercise.unilateral ? 'sides' : ''}`}>
        {rows.map((r, i) => (
          <SetRow
            key={r.key}
            exercise={exercise}
            index={i}
            side={saved[i] ? (saved[i].set.side ?? sideOfSet(exercise, saved[i].set.idx)) : sideOfSet(exercise, newFrom + i - saved.length)}
            row={r}
            saved={i < saved.length}
            onChange={(part) => {
              setError(null);
              setRows(rows.map((x) => (x.key === r.key ? { ...x, ...part } : x)));
            }}
            onRemove={
              i < saved.length
                ? () => setAsking(i)
                : rows.length === 1
                ? undefined
                : () => {
                    setError(null);
                    setRows(rows.filter((x) => x.key !== r.key));
                  }
            }
          />
        ))}
      </div>
      <button
        className="add-set"
        onClick={() => {
          // The same as the last one: most often only little differs.
          const last = rows.at(-1)!;
          setRows([...rows, { ...last, key: last.key + 1 }]);
        }}
      >
        + Seria
      </button>
      {error && (
        <p className="error small hint" role="alert">
          {error}
        </p>
      )}
      <div className="row even">
        <button className="btn secondary cancel" onClick={onCancel}>
          Anuluj
        </button>
        <button className="btn" disabled={saving} onClick={() => void save()}>
          Zapisz
        </button>
      </div>
      {asking !== null && (
        <RemoveFromDay title={`Usunąć serię ${asking + 1}?`} onRemove={() => void remove(asking)} onClose={() => setAsking(null)}>
          {`Seria ${formatResult(exercise.type, saved[asking]!.set)} zniknie z\u00a0tego treningu${rows.length === 1 ? ', a\u00a0ćwiczenie będzie pominięte' : ''}.`}
          <br />
          <strong>Tej operacji nie da się cofnąć!</strong>
        </RemoveFromDay>
      )}
    </>
  );
}
