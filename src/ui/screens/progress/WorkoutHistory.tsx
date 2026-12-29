import { useRef, useState } from 'react';
import {
  changeSets,
  dateKey,
  deleteWorkout,
  formatDuration,
  plural,
  useChartExercises,
  useWorkoutSummary,
  type Exercise,
  type WorkoutSummaryView,
} from '../../../core';
import { BackLink, ChevronIcon, CrossIcon, Dialog, PencilIcon, PlusIcon, QuestionIcon } from '../../components';
import { DOT_DATE, formatResult, formatSets } from '../../format';
import { SwipeCards } from '../../SwipeCards';
import { useTitle } from '../../title';
import { DeleteWorkout } from '../DayEditWindows';
import { RoundButton } from '../DayHistory';
import { ChooseExercise } from '../exercises/ChooseExercise';
import { RemoveFromDay } from '../RemoveFromDay';
import { SetsForm, type TypedSet } from './SetsForm';
import { WorkoutTimesWindow } from './WorkoutTimesWindow';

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
  const open = exercises.find((e) => e.exercise.id === openId) ?? (added?.exercise.id === openId ? added : undefined);
  const others = library?.filter((x) => !exercises.some((e) => e.exercise.id === x.exercise.id)) ?? [];

  function remove() {
    setAsking(false);
    deleteWorkout(session.id).then(onBack, () => setFailed(true));
  }

  return (
    <div className="workout-history" data-fit>
      <div className="back-row">
        <BackLink onClick={onBack} label={backLabel} />
        <RoundButton label="Popraw datę i czas" onClick={() => setCorrecting(true)}>
          <PencilIcon />
        </RoundButton>
      </div>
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
      <section aria-label="Ćwiczenia">
        <div className="exercises-head">
          <h2>Ćwiczenia</h2>
          {others.length > 0 && (
            <button className="add-exercise" onClick={() => setChoosing(true)}>
              + Ćwiczenie
            </button>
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
          Nie udało się usunąć. Spróbuj jeszcze raz.
        </p>
      )}
      <button className="btn flat" onClick={() => setAsking(true)}>
        Usuń trening
      </button>

      {open && <SetsWindow key={open.exercise.id} sessionId={session.id} done={open} timesKnown={timesKnown} onDetails={() => onOpenExercise(open.exercise.id)} onClose={() => onOpen(null)} />}
      {correcting && <WorkoutTimesWindow session={session} minutes={timesKnown && totalSec !== null ? Math.round(totalSec / 60) : null} onClose={() => setCorrecting(false)} />}
      {choosing && (
        <ChooseExercise
          title="Dodaj ćwiczenie"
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
const asAdded = (exercise: Exercise): Done => ({ exercise, skipped: true, addedLater: true, plannedSets: 1, durationSec: null, sets: [] });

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

/** The sets of one exercise with their times; „Edytuj” corrects them all at once and adds new ones. */
function SetsWindow({
  sessionId,
  done,
  timesKnown,
  onDetails,
  onClose,
}: {
  sessionId: string;
  done: Done;
  timesKnown: boolean;
  onDetails: () => void;
  onClose: () => void;
}) {
  const { exercise, durationSec, sets, addedLater, plannedSets } = done;
  const [changing, setChanging] = useState(false);
  // Left out: there is nothing to show, only something to add.
  const none = sets.length === 0;
  const editing = changing || none;
  const cancel = useRef(onClose);
  const [skipping, setSkipping] = useState(false);
  const [failed, setFailed] = useState(false);
  const leaveOut = addedLater ? 'Usuń z treningu' : 'Pomiń ćwiczenie';

  async function save(typed: TypedSet[]) {
    await changeSets(sessionId, exercise.id, {
      removed: sets.filter(({ set }) => !typed.some((t) => t.set?.id === set.id)).map(({ set }) => set.id),
      corrected: typed.flatMap(({ set, result }) => (set && (set.load !== result.load || set.value !== result.value) ? { setId: set.id, result } : [])),
      added: typed.flatMap(({ set, result }) => (set ? [] : result)),
    });
    if (typed.length === 0) onClose();
    else setChanging(false);
  }

  function skip() {
    setSkipping(false);
    save([]).catch(() => setFailed(true));
  }
  return (
    // While typing, a tap outside does not close it: nothing typed is lost.
    <Dialog label={exercise.name} className="window workouts" tapOutside={!editing} onClose={() => (editing ? cancel.current() : onClose())}>
      <div className="workouts-title">
        <div>
          <h2>{exercise.name}</h2>
          {editing ? <span>{none ? 'Dodaj serie' : 'Popraw serie'}</span> : timesKnown && durationSec !== null && <span>czas {formatDuration(durationSec)}</span>}
        </div>
        {!editing && (
          <div className="round-buttons">
            <RoundButton label="Szczegóły ćwiczenia" onClick={onDetails}>
              <QuestionIcon />
            </RoundButton>
            <RoundButton label="Zamknij" onClick={onClose}>
              <CrossIcon />
            </RoundButton>
          </div>
        )}
      </div>
      {editing ? (
        <SetsForm
          exercise={exercise}
          sets={none ? Array.from({ length: Math.max(1, plannedSets) }, () => null) : sets.map(({ set }) => set)}
          saved={!none}
          mustHaveOne={none}
          skip={none ? undefined : { label: leaveOut, onClick: () => setSkipping(true) }}
          cancelRef={cancel}
          onSave={save}
          onCancel={none ? onClose : () => setChanging(false)}
        />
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
          <button className="btn secondary edit-sets" onClick={() => setChanging(true)}>
            Edytuj
          </button>
        </>
      )}
      {failed && (
        <p className="error small" role="alert">
          Nie udało się zapisać. Spróbuj jeszcze raz.
        </p>
      )}
      {skipping && (
        <RemoveFromDay title={addedLater ? 'Usunąć ćwiczenie z\u00a0treningu?' : 'Pominąć ćwiczenie?'} confirm={addedLater ? 'Usuń' : 'Pomiń'} onRemove={skip} onClose={() => setSkipping(false)}>
          {`Z\u00a0tego treningu ${plural(sets.length, 'zniknie', 'znikną', 'zniknie')} ${sets.length}\u00a0${plural(sets.length, 'seria', 'serie', 'serii')}.`}
          <br />
          <strong>Tej operacji nie da się cofnąć!</strong>
        </RemoveFromDay>
      )}
    </Dialog>
  );
}
