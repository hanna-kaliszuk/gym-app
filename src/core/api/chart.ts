import { useLiveQuery } from 'dexie-react-hooks';
import { chartChoice, chooseChart, type ChartChoice } from '../db/chartChoice';
import { db } from '../db/db';
import type { Exercise } from '../db/types';
import { chartExercise, chartExercises, exerciseChart, type ChartMonths, type ExerciseChart } from '../domain/exerciseChart';

export interface ExerciseChartData {
  months: ChartMonths;
  /** The chosen exercise, or the one done most often; null with nothing chosen and nothing done. */
  exercise: Exercise | null;
  chart: ExerciseChart | null;
}

/** The chart in Postępy and what is chosen for it. `undefined` while loading. */
export function useExerciseChart(): ExerciseChartData | undefined {
  const data = useLiveQuery(async () => ({
    choice: await chartChoice(db),
    exercises: await db.exercises.toArray(),
    sets: await db.sets.toArray(),
    sessions: await db.sessions.toArray(),
  }));
  if (!data) return undefined;
  const { choice, exercises, sets, sessions } = data;
  const exercise = chartExercise(choice.exerciseId, exercises, sets, sessions);
  const own = sets.filter((s) => s.exerciseId === exercise?.id);
  return {
    months: choice.months,
    exercise,
    chart: exercise && exerciseChart(exercise.type, own, sessions, choice.months, new Date()),
  };
}

/** The period, the exercise, or both; what is not given stays. */
export const saveChartChoice = (change: Partial<ChartChoice>): Promise<void> => chooseChart(db, change);

/** Exercises to choose from, those done most often first. `undefined` while loading. */
export function useChartExercises(): { exercise: Exercise; workouts: number }[] | undefined {
  return useLiveQuery(async () => chartExercises(await db.exercises.toArray(), await db.sets.toArray(), await db.sessions.toArray()));
}
