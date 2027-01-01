/**
 * The app's core: data, rules and features — everything except how it looks.
 *
 * This file is the ONLY thing the UI (src/ui) may import from the core. Screens get their
 * data from the `use…` hooks here (they update by themselves when data changes) and change
 * data only through the actions here. Storage, progression, the queue, records, backups,
 * updates… all stay behind this line, so the UI can be redesigned freely without touching
 * them (tests/architecture.test.ts enforces it). See docs/architecture.md.
 */

// Starting the app
export { startCore } from './api/settings';

// Trening: start screen, active workout, finished workouts
export { useTrainingHome, startWorkout, setActivityDone, type TrainingHome } from './api/training';
export {
  useWorkoutScreen,
  endWarmup,
  startSet,
  chooseLoad,
  endSet,
  saveSet,
  addRest,
  skipExercise,
  goToExercise,
  pauseWorkout,
  resumeWorkout,
  finishWorkout,
  discardWorkout,
  deleteWorkout,
  correctSet,
  changeSets,
  changeWorkoutTimes,
  setEntryRules,
  checkSetEntry,
  useWorkoutSummary,
  usePeriodWorkouts,
  type WorkoutHistoryItem,
  type PeriodWorkouts,
  type SetResult,
  type SetEntryRules,
  type WorkoutScreen,
  type MainAction,
  type BlockedActions,
  type WorkoutSummaryView,
} from './api/workout';
export { notInWorkout, setChanges, sidesOfSets, type SetChanges, type TypedSet } from './domain/finishedWorkout';

// Plan: plans and the exercise library
export {
  useWeekPlans,
  usePlanEditor,
  createPlan,
  savePlan,
  checkPlanName,
  useNextTarget,
  deletePlan,
  archivePlan,
  restorePlan,
  addPlanToDay,
  removePlanFromDay,
  usePlanTimes,
  useDayPlans,
  useExercise,
  useExerciseLibrary,
  useExerciseUsage,
  matchesSearch,
  saveExercise,
  archiveExercise,
  restoreExercise,
  deleteExercise,
  type ExerciseInput,
  type WeekPlans,
  type PlanEditorData,
} from './api/plans';
export { newExerciseValues } from './domain/newExercise';
// A plan not saved yet
export {
  SETS_LIMITS,
  REST_LIMITS,
  draftOf,
  draftChanged,
  sortedDays,
  usableItems,
  withExercise,
  withoutExercise,
  withChange,
  withMoved,
  type PlanDraft,
} from './domain/planDraft';

// Postępy: the calendar of workouts and activities
export { useDaysDone, useCalendarMonths, saveCalendarMonths } from './api/calendar';
export { calendarMonth, recentWeeks, type CalendarDay, type CalendarMonth, type CalendarMonths, type DayKind, type DaysDone } from './domain/calendar';

// One day: its history, or what is planned for it
export { useDayAhead, useDayHistory, addDoneActivity, removeDoneActivity } from './api/day';
export {
  usePastWorkoutDraft,
  savePastWorkout,
  type PastExercise,
  type PastResult,
  type PastWorkoutDraft,
  type PastWorkoutInput,
} from './api/pastWorkout';
export type { DayAhead, PlanAhead } from './domain/dayAhead';
export type { DayActivity, DayHistory, DayWorkout } from './domain/dayHistory';

// Postępy: the weekly goal and the streak
export { useGoalProgress } from './api/goals';
export type { GoalProgress, WeekOfYear } from './domain/weekGoals';

// Postępy: the chart of one exercise, and its setting in Ustawienia
export { useExerciseChart, useChartExercises, saveChartChoice, type ExerciseChartData } from './api/chart';
export { setRanges, type ChartChange, type ChartMonths, type ExerciseChart, type ExerciseChartPoint, type SetRanges } from './domain/exerciseChart';

// Postępy: exercises, body, photos
export {
  useExerciseProgress,
  useExerciseHistory,
  useBody,
  useMeasurements,
  saveMeasurements,
  deleteMeasuredDay,
  WrongValues,
  usePhotos,
  preparePicture,
  addPhotos,
  savePhoto,
  deletePhoto,
  type ExerciseProgressData,
  type ExerciseHistoryData,
  type BodyData,
  type MeasurementsData,
  type Picture,
} from './api/progress';
export { dragCrop, MIDDLE, shownPart, zoomCrop, type PhotoCrop, type PhotoPart, type PictureSize } from './domain/photoCrop';
export { choosePhotoDay, photoBefore, photoPair, type ChosenPair, type PairSide, type PhotoPair } from './domain/photoPair';
export { dayBefore, measuredDay, nearestDay, openMetric, valuesBefore, type MeasuredDay, type MeasuredValue } from './domain/bodyDay';

// Postępy: the goal of the body and the reminders, both set in Ustawienia
export {
  useBodyGoal,
  usePastGoals,
  chooseGoalMetric,
  saveGoalStart,
  saveGoalTarget,
  saveGoalStartDate,
  saveGoalEndDate,
  finishGoal,
  deletePastGoal,
  deleteGoal,
  saveBodyMonths,
  useBodyReminders,
  saveBodyReminders,
  type BodyGoalData,
  type PastGoal,
  type BodyRemindersData,
} from './api/bodyGoal';
export type { BodyChange, BodyGoal, BodyGoalView, BodyMonths, DayValue, FinishedBodyGoal, GoalLeft, GoalLevel, GoalNews, GoalPace } from './domain/bodyGoal';
export { reminderDelay, type BodyReminders, type ReminderDelay, type ReminderState, type ReminderWeeks } from './domain/bodyReminders';

// Archiwum: archived plans, exercises and activities
export { useArchive, usePlanWorkouts, useActivityDone, searchMatch, type Archive } from './api/archive';

// Ustawienia: the queue of plans
export { useQueueState, resetQueue, type QueueState } from './api/queue';

// Ustawienia: activities, theme, plan import, backup, updates
export {
  useActivities,
  saveActivity,
  addOneOffActivity,
  deleteActivity,
  archiveActivity,
  restoreActivity,
  addActivityToDay,
  removeActivityFromDay,
  saveTheme,
  readPlanFile,
  importPlan,
  useLastExport,
  exportBackup,
  readBackupFile,
  restoreFromBackup,
  resetAllData,
  APP_VERSION,
  checkForUpdates,
  applyUpdate,
  useUpdateReady,
  type ActivityInput,
  type Theme,
  type PlanFile,
  type ParsedBackup,
  type Release,
  type UpdateStatus,
} from './api/settings';

// Helpers for showing values (numbers in Polish format, dates, plurals)
export { parseNumber, formatNumber, stepLoad, formatDuration, plural } from './domain/numbers';
export { dateKey, daysBetween, WEEKDAY_NAMES } from './domain/dates';
export { lastDayOf, monthChoice, periodOf, weeksOf, type Period, type PeriodChoice, type Range } from './domain/periods';
export { isPaused } from './domain/pauses';

// Numbers offered for the result of a set
export { valueChoices } from './domain/valueChoices';

// Data types
export type {
  Activity,
  Exercise,
  ExerciseType,
  Measurement,
  Metric,
  Photo,
  PhotoPose,
  Plan,
  PlanItem,
  Session,
  SetLog,
  Side,
  Target,
  Weekday,
} from './db/types';
export { sideOfSet, type WorkoutView } from './domain/workoutView';
export type { PlanTime } from './domain/planTime';
export { ARCHIVE_ORDERS, PLAN_ORDERS, sortArchived, sortPlans, type Archived, type ArchiveOrder, type PlanOrder } from './domain/planOrder';
export type { ChartMetric } from './domain/records';
export type { RecordEvent } from './domain/progress';
export type { WeekDay, WeekSummary } from './domain/weekSummary';
export type { ImportPreview } from './import/applyImport';
