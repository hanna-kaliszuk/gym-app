import { useExerciseHistory, type ChartMonths } from '../../../core';
import { BackLink } from '../../components';
import { useTitle } from '../../title';
import { ExerciseResults } from './ExerciseResults';
import { T } from '../../texts';

/** The history of one exercise: how it changed in a period, its record, and its last workouts. */
export function ExerciseProgress({
  exerciseId,
  months,
  onMonths,
  card,
  onCard,
  backLabel,
  onBack,
  onOpenSession,
}: {
  exerciseId: string;
  /** Period of the chart; the record and the workouts are of all time. */
  months: ChartMonths;
  onMonths: (months: ChartMonths) => void;
  /** The card of workouts in view. */
  card: number;
  onCard: (card: number) => void;
  backLabel: string;
  onBack: () => void;
  onOpenSession: (sessionId: string) => void;
}) {
  const data = useExerciseHistory(exerciseId, months);
  useTitle(T.finished.exerciseHistory);

  if (data === undefined) return null;
  if (data === null) return <BackLink onClick={onBack} />;

  return (
    <div className="exercise-history" data-fit>
      <BackLink onClick={onBack} label={backLabel} />
      <ExerciseResults named data={data} months={months} onMonths={onMonths} card={card} onCard={onCard} onOpenSession={onOpenSession} />
    </div>
  );
}
