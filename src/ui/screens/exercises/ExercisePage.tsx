import { useCallback, useLayoutEffect, useState, type ReactNode } from 'react';
import {
  archiveExercise,
  deleteExercise,
  formatNumber,
  useExercise,
  useExerciseChart,
  useExerciseHistory,
  useExerciseUsage,
  type ChartMonths,
  type Exercise,
} from '../../../core';
import { BackLink, BoxIcon, ChevronIcon, TrashIcon } from '../../components';
import { useReturnScroll } from '../../hooks';
import { useTitle } from '../../title';
import { limits } from '../plan/PlanEditWindows';
import { ExerciseResults } from '../progress/ExerciseResults';
import { HistoryPages, historyPageName, type HistoryPage } from '../progress/HistoryPages';
import { ExerciseFieldWindow, fieldName, type EditedField } from './ExerciseFieldWindow';
import { TYPE_LABEL } from './ExerciseForm';
import { ArchiveExercise, DeleteExercise } from './ExerciseWindows';

type Tab = 'details' | 'results';

const TABS: [Tab, string][] = [
  ['details', 'Szczegóły'],
  ['results', 'Wyniki'],
];

/** One exercise of the library: its settings, and how it went. A workout opened from the results shows here too. */
export function ExercisePage({ exerciseId, backLabel, onBack }: { exerciseId: string; backLabel?: string; onBack: () => void }) {
  const exercise = useExercise(exerciseId);
  const chosenMonths = useExerciseChart()?.months;
  // Kept here, to be the same after coming back from a workout.
  const [tab, setTab] = useState<Tab>('details');
  const [months, setMonths] = useState<ChartMonths | null>(null);
  const [card, setCard] = useState(0);
  const [trail, setTrail] = useState<HistoryPage[]>([]);
  useReturnScroll(trail.length === 0 ? 'exercise' : historyPageName(trail));
  useLayoutEffect(() => window.scrollTo(0, 0), []);

  if (exercise === undefined) return null;
  if (exercise === null) return <BackLink onClick={onBack} label={backLabel} />;
  if (trail.length > 0) return <HistoryPages trail={trail} onTrail={setTrail} months={chosenMonths ?? 3} backLabel={exercise.name} />;
  return (
    <Tabs exercise={exercise} tab={tab} onTab={setTab} backLabel={backLabel} onBack={onBack}>
      {tab === 'details' ? (
        <Details exercise={exercise} onGone={onBack} />
      ) : (
        <Results
          exerciseId={exercise.id}
          months={months ?? chosenMonths ?? 3}
          onMonths={setMonths}
          card={card}
          onCard={setCard}
          onOpenSession={(id) => setTrail([{ kind: 'workout', id, openId: null, card: 0 }])}
        />
      )}
    </Tabs>
  );
}

function Tabs({
  exercise,
  tab,
  onTab,
  backLabel,
  onBack,
  children,
}: {
  exercise: Exercise;
  tab: Tab;
  onTab: (tab: Tab) => void;
  backLabel?: string;
  onBack: () => void;
  children: ReactNode;
}) {
  const [renaming, setRenaming] = useState(false);
  useTitle(
    exercise.name,
    useCallback(() => setRenaming(true), []),
  );
  return (
    <div className="exercise-history exercise-page" data-fit>
      <BackLink onClick={onBack} label={backLabel} />
      <div className="kinds" role="tablist" aria-label="Ćwiczenie">
        {TABS.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => onTab(id)}>
            {label}
          </button>
        ))}
      </div>
      {children}
      {renaming && <ExerciseFieldWindow exercise={exercise} field="name" onClose={() => setRenaming(false)} />}
    </div>
  );
}

function Results({ exerciseId, months, ...rest }: { exerciseId: string } & Omit<Parameters<typeof ExerciseResults>[0], 'data' | 'named'>) {
  const data = useExerciseHistory(exerciseId, months);
  return data ? <ExerciseResults data={data} months={months} {...rest} /> : null;
}

/** Each row opens a window that saves by itself, so nothing on the page waits to be saved. */
function Details({ exercise, onGone }: { exercise: Exercise; onGone: () => void }) {
  const [editing, setEditing] = useState<EditedField | null>(null);
  const [asking, setAsking] = useState<'archive' | 'delete' | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const usage = useExerciseUsage(exercise.id);
  if (!usage) return null;
  const plans = usage.plans
    .filter((p) => p.items.some((i) => i.exerciseId === exercise.id))
    .map((p) => p.name)
    .sort((a, b) => a.localeCompare(b, 'pl', { numeric: true }));

  const rows: [EditedField, string, string][] = [
    ['type', 'Typ', TYPE_LABEL[exercise.type]],
    ['unilateral', 'Strony', exercise.unilateral ? 'Jednostronne' : 'Obustronne'],
    ['limits', fieldName(exercise, 'limits'), limits({ exercise })],
    ['increment', 'Skok', `${formatNumber(exercise.increment)} kg`],
    ['startLoad', fieldName(exercise, 'startLoad'), exercise.startLoad === undefined ? 'brak' : `${formatNumber(exercise.startLoad)} kg`],
  ];

  async function leave(action: Promise<void>, failed: string) {
    setAsking(null);
    try {
      await action;
      onGone();
    } catch {
      setFailure(failed);
    }
  }

  return (
    <>
      <ul className="exercise-facts">
        {rows.map(([field, name, value]) => (
          <li key={field}>
            <button onClick={() => setEditing(field)}>
              <b>{name}</b>
              <span>{value}</span>
              <ChevronIcon />
            </button>
          </li>
        ))}
        <li>
          <b>W planach</b>
          <span>{plans.join(', ') || 'w żadnym'}</span>
        </li>
      </ul>
      {failure && (
        <p className="error small" role="alert">
          {failure}
        </p>
      )}
      <div className="plan-end">
        <button className="btn flat with-icon" onClick={() => setAsking('delete')}>
          <TrashIcon />
          Usuń ćwiczenie
        </button>
        <button className="btn flat with-icon" onClick={() => setAsking('archive')}>
          <BoxIcon />
          Archiwizuj
        </button>
      </div>
      {editing && <ExerciseFieldWindow exercise={exercise} field={editing} onClose={() => setEditing(null)} />}
      {asking === 'archive' && (
        <ArchiveExercise
          exercise={exercise}
          onArchive={() => void leave(archiveExercise(exercise.id), 'Nie udało się zarchiwizować. Spróbuj jeszcze raz.')}
          onClose={() => setAsking(null)}
        />
      )}
      {asking === 'delete' && (
        <DeleteExercise
          exercise={exercise}
          onDelete={() => void leave(deleteExercise(exercise.id), 'Nie udało się usunąć. Spróbuj jeszcze raz.')}
          onClose={() => setAsking(null)}
        />
      )}
    </>
  );
}
