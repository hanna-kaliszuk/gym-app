import type { Exercise, Session, SetLog, Target } from '../db/types';
import { frozenNow } from './pauses';
import { targetDuringWorkout, targetOfSet } from './progression';
import { exerciseStatus, measuredValue, workoutView, type ExerciseStatus, type WorkoutView } from './workoutView';

/** The result of one set: load (kg; null only before it is known) and reps or seconds. */
export interface SetResult {
  load: number | null;
  value: number;
}

export interface WorkoutScreen {
  /** Phase, clocks, set numbers — see WorkoutView. */
  view: WorkoutView;
  /** Missing only if the exercise was deleted from the database. */
  exercise: Exercise | undefined;
  nextExercise: Exercise | undefined;
  /** Its sets already saved (when it was left in the middle), and the load for its coming set. */
  nextExerciseDone: SetLog[];
  nextExerciseLoad: number | null;
  /** All exercises of the workout in the order of the plan. */
  exercises: { index: number; name: string; status: ExerciseStatus; setsDone: number; plannedSets: number; current: boolean }[];
  /** Target of the current exercise's set that is coming, running or being entered. */
  target: Target;
  /** The same target if the set is saved with another load (null = not known). */
  targetWith: (load: number | null) => Target;
  /** Target of the set after it, shown behind the window while a set is being saved. */
  targetAfter: Target;
  /** Target of the next exercise's coming set. */
  nextExerciseTarget: Target | null;
  /** Pre-filled values for entering the set: the load chosen during the rest, used last, or proposed. */
  entryInitial: SetResult;
  /** The value was measured by the clock of the set (time exercises), so only the load is entered. */
  measured: boolean;
  /** The primary button starts a set of the next exercise. */
  startsNextExercise: boolean;
}

/**
 * Everything the active-workout screen shows and allows, from the saved workout, its sets and all
 * exercises by id. `null` if there is nothing to show (the workout is not active).
 */
export function workoutScreen(session: Session, sets: SetLog[], exercises: Map<string, Exercise>, now: number): WorkoutScreen | null {
  const view = workoutView(session, sets, frozenNow(session, now));
  if (!view) return null;
  const chosenFor = (exIdx: number) => (view.chosen?.exIdx === exIdx ? view.chosen.load : null);
  const chosen = view.chosen?.exIdx === view.exIdx ? view.chosen : undefined;
  const usedLoad = view.setsDone[view.setsDone.length - 1]?.load;
  const exercise = exercises.get(view.exercise.exerciseId);
  const nextExercise = view.nextExercise ? exercises.get(view.nextExercise.exerciseId) : undefined;
  const setsOf = (exerciseId: string) => sets.filter((s) => s.exerciseId === exerciseId).sort((a, b) => a.idx - b.idx);
  const nextExerciseDone = view.nextExercise ? setsOf(view.nextExercise.exerciseId) : [];
  const targetOf = (index: number, load = chosenFor(view.exIdx)) =>
    exercise
      ? targetDuringWorkout(exercise, view.exercise, view.setsDone, index, load)
      : targetOfSet(view.exercise, index);
  const target = targetOf(view.setsDone.length);
  const measured = exercise ? measuredValue(exercise, view.setSec) : null;
  return {
    view,
    exercise,
    nextExercise,
    nextExerciseDone,
    nextExerciseLoad: nextExerciseDone.at(-1)?.load ?? view.nextExercise?.target.load ?? null,
    exercises: session.exercises.map((e, index) => ({
      index,
      name: exercises.get(e.exerciseId)?.name ?? '?',
      status: exerciseStatus(session, sets, index),
      setsDone: setsOf(e.exerciseId).length,
      plannedSets: e.plannedSets,
      current: index === (view.nextSetExIdx ?? view.exIdx),
    })),
    target,
    targetWith: (load) => targetOf(view.setsDone.length, load),
    targetAfter: targetOf(view.setsDone.length + 1),
    nextExerciseTarget:
      view.nextExercise && nextExercise
        ? targetDuringWorkout(nextExercise, view.nextExercise, nextExerciseDone, nextExerciseDone.length, chosenFor(view.nextExIdx!))
        : null,
    entryInitial: { load: chosen ? chosen.load : usedLoad !== undefined ? usedLoad : view.exercise.target.load, value: measured ?? target.value },
    measured: measured !== null,
    startsNextExercise: view.nextSetExIdx !== null && view.nextSetExIdx !== view.exIdx,
  };
}
