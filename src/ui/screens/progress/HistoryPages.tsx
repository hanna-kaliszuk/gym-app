import type { ChartMonths } from '../../../core';
import { ExercisePage } from '../exercises/ExercisePage';
import { ExerciseProgress } from './ExerciseProgress';
import { WorkoutHistory } from './WorkoutHistory';
import { T } from '../../texts';

/** A page about the past, with what is open on it, so that it is the same after coming back. */
export type HistoryPage =
  | { kind: 'workout'; id: string; openId: string | null; card: number }
  | { kind: 'exercise'; id: string; months: ChartMonths | null; card: number }
  /** The same page as in „Ustawienia” › „Ćwiczenia”. It keeps what is open on it by itself. */
  | { kind: 'details'; id: string };

const NAMES = { workout: T.finished.history, exercise: T.finished.exerciseHistory, details: T.finished.exerciseDetails } as const;

/** Another one for each page, also for the same workout opened again further on. */
export const historyPageName = (trail: HistoryPage[]): string => {
  const page = trail.at(-1)!;
  return `${trail.length} ${page.kind} ${page.id}`;
};

/** Pages opened one from another, e.g. a workout, one of its exercises, another workout with it. The last one shows. */
export function HistoryPages({
  trail,
  onTrail,
  months,
  backLabel,
}: {
  trail: HistoryPage[];
  /** Empty = back where the first one was opened. */
  onTrail: (trail: HistoryPage[]) => void;
  /** Period of the chart until another is chosen. */
  months: ChartMonths;
  /** The page the first one was opened from. */
  backLabel: string;
}) {
  const page = trail.at(-1);
  if (!page) return null;
  const before = trail.at(-2);
  const common = { backLabel: before ? NAMES[before.kind] : backLabel, onBack: () => onTrail(trail.slice(0, -1)) };
  const change = (to: HistoryPage) => onTrail([...trail.slice(0, -1), to]);
  if (page.kind === 'details') return <ExercisePage key={historyPageName(trail)} {...common} exerciseId={page.id} />;
  if (page.kind === 'workout')
    return (
      <WorkoutHistory
        key={historyPageName(trail)}
        {...common}
        card={page.card}
        sessionId={page.id}
        openId={page.openId}
        onOpen={(openId) => change({ ...page, openId })}
        onCard={(card) => change({ ...page, card })}
        onOpenExercise={(id) => onTrail([...trail, { kind: 'details', id }])}
      />
    );
  return (
    <ExerciseProgress
      key={historyPageName(trail)}
      {...common}
      card={page.card}
      exerciseId={page.id}
      months={page.months ?? months}
      onMonths={(chosen) => change({ ...page, months: chosen })}
      onCard={(card) => change({ ...page, card })}
      onOpenSession={(id) => onTrail([...trail, { kind: 'workout', id, openId: null, card: 0 }])}
    />
  );
}
