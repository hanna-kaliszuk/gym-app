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

  /**
   * While a set is being saved the screen behind the window is already as it will be after saving.
   * So after the last planned set of an exercise it is about the next one, saved or not yet.
   */
  aboutNext: boolean;
  /** The exercise the screen is about, with its coming or running set. null = it was deleted from the database. */
  shown: ShownExercise | null;
  /** The set that comes next (after saving, while one is being saved); null = none, the workout can end. */
  coming: ComingSet | null;
  /** The exercise after the one shown (in the warm-up: the first one). */
  upNext: Exercise | undefined;
  /** Nothing comes after the one shown. */
  isLast: boolean;

  /** What the main button does now. */
  mainAction: MainAction;
  /** While a set is being saved: what it will do once that is done. null = no set to save. */
  actionAfterSave: 'startSet' | 'finish' | null;
  /** Why each rare action is not possible now; null = it is. */
  blocked: BlockedActions;
}

export type MainAction = 'resume' | 'endWarmup' | 'startSet' | 'endSet' | 'saveSet' | 'finish';

export interface BlockedActions {
  /** Going to another exercise. `unsavedSet` = a set is running or not saved yet. */
  goTo: 'paused' | 'unsavedSet' | null;
  /**
   * A set of `exercise` beyond the plan. `setsLeft` = its planned ones are not all done;
   * `alreadyNext` = the coming set is an extra one already.
   */
  extraSet: 'paused' | 'unsavedSet' | 'warmup' | 'setsLeft' | 'alreadyNext' | null;
  /**
   * Skipping the exercise shown. `onlyOneLeft` = the workout is finished instead; `extraSet` = its
   * planned sets are done, an extra one is coming; `nothingLeft` = all exercises are done or skipped.
   */
  skip: 'paused' | 'unsavedSet' | 'warmup' | 'onlyOneLeft' | 'extraSet' | 'nothingLeft' | null;
  /**
   * Correcting the last set of `exercise` (the last of `view.setsDone`) when the screen is already
   * about the next one; also during a pause. `inTable` = its sets are on the screen, corrected there.
   */
  correctLast: 'noSets' | 'inTable' | 'unsavedSet' | null;
}

export interface ShownExercise {
  exercise: Exercise;
  plannedSets: number;
  setsDone: SetLog[];
  target: Target;
  /** 1-based; above `plannedSets` = an extra set. When `finished`, the number of the last one. */
  setNumber: number;
  /** All sets done and nothing comes after them. */
  finished: boolean;
}

export interface ComingSet {
  /** Index of its exercise in the workout. */
  exIdx: number;
  exercise: Exercise;
  /** Chosen during the rest, used last, or proposed; null = not known. */
  load: number | null;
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
  const targetAfter = targetOf(view.setsDone.length + 1);
  const nextExerciseLoad = nextExerciseDone.at(-1)?.load ?? view.nextExercise?.target.load ?? null;
  const nextExerciseTarget =
    view.nextExercise && nextExercise
      ? targetDuringWorkout(nextExercise, view.nextExercise, nextExerciseDone, nextExerciseDone.length, chosenFor(view.nextExIdx!))
      : null;
  const entryInitial = { load: chosen ? chosen.load : usedLoad !== undefined ? usedLoad : view.exercise.target.load, value: measured ?? target.value };
  const startsNextExercise = view.nextSetExIdx !== null && view.nextSetExIdx !== view.exIdx;

  const warmup = view.phase === 'warmup';
  const saving = view.phase === 'entry';
  const doneAfter = view.setsDone.length + (saving ? 1 : 0);
  const plannedDoneAfter = doneAfter >= view.plannedSets;
  const aboutNext = !!nextExercise && (saving ? plannedDoneAfter : startsNextExercise);
  const comingIdx = !saving ? view.nextSetExIdx : aboutNext ? view.nextExIdx : plannedDoneAfter ? null : view.exIdx;
  const comingExercise = aboutNext ? nextExercise : exercise;
  const finished = comingIdx === null;
  const setNumber = (aboutNext ? nextExerciseDone.length : doneAfter) + (finished ? 0 : 1);
  const goOn = finished ? 'finish' : 'startSet';
  const after = aboutNext ? view.afterNextExercise : view.nextExercise;

  const wait = view.paused ? 'paused' : saving || view.phase === 'set' ? 'unsavedSet' : null;
  const notResting = wait ?? (warmup ? 'warmup' : null);
  const blocked: BlockedActions = {
    goTo: wait,
    extraSet: notResting ?? (!view.plannedDone ? 'setsLeft' : comingIdx === view.exIdx ? 'alreadyNext' : null),
    skip: notResting ?? (aboutNext ? null : !view.plannedDone ? (view.nextExIdx === null ? 'onlyOneLeft' : null) : finished ? 'nothingLeft' : 'extraSet'),
    correctLast: view.setsDone.length === 0 ? 'noSets' : !aboutNext ? 'inTable' : saving ? 'unsavedSet' : null,
  };

  return {
    view,
    exercise,
    nextExercise,
    nextExerciseDone,
    nextExerciseLoad,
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
    targetAfter,
    nextExerciseTarget,
    entryInitial,
    measured: measured !== null,
    startsNextExercise,
    aboutNext,
    shown: !exercise
      ? null
      : aboutNext && nextExercise && view.nextExercise
        ? {
            exercise: nextExercise,
            plannedSets: view.nextExercise.plannedSets,
            setsDone: nextExerciseDone,
            target: nextExerciseTarget ?? view.nextExercise.target,
            setNumber,
            finished,
          }
        : { exercise, plannedSets: view.plannedSets, setsDone: view.setsDone, target: saving && !plannedDoneAfter ? targetAfter : target, setNumber, finished },
    coming:
      comingIdx !== null && comingExercise
        ? {
            exIdx: comingIdx,
            exercise: comingExercise,
            load: view.chosen?.exIdx === comingIdx ? view.chosen.load : aboutNext ? nextExerciseLoad : entryInitial.load,
          }
        : null,
    upNext: warmup ? exercise : after ? exercises.get(after.exerciseId) : undefined,
    isLast: !warmup && !after,
    mainAction: view.paused ? 'resume' : warmup ? 'endWarmup' : view.phase === 'set' ? 'endSet' : saving ? 'saveSet' : goOn,
    actionAfterSave: saving ? goOn : null,
    blocked,
  };
}
