import type { Texts } from '.';

/** English texts of the core. The words of a plan file stay Polish: they are its format (see planMarkdown.ts). */
export const en: Texts = {
  app: { name: 'Trening', description: 'Offline workout log' },

  locale: 'en-GB',
  decimalMark: '.',
  weekdays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],

  metrics: { weight: 'Body weight', waist: 'Waist', hips: 'Hips', thigh: 'Thigh', arm: 'Biceps' },

  errors: {
    aboveZero: 'Enter a number above 0',
    valueAboveZero: 'The value must be above 0',
    chooseDate: 'Choose a date',
    wrongDate: 'Wrong date',
    invalidDate: 'Invalid date',
    dayNotYet: 'This day has not come yet',
    minutes: 'Enter the time in minutes',
  },

  exercise: {
    name: 'Enter a name',
    nameTaken: 'There is already an exercise with this name',
    lower: 'Lower limit: a whole number ≥ 1',
    upper: 'Upper limit: a whole number ≥ 1',
    upperBelowLower: 'The upper limit cannot be below the lower one',
    increment: 'The step must be above 0',
    startLoad: 'The starting weight cannot be below 0',
    missing: 'There is no such exercise',
    inWorkout: 'This exercise is in the current workout',
  },

  plan: {
    name: 'Enter a name for the plan',
    nameInArchive: 'A plan with this name is in the Archive',
    nameTaken: 'There is already a plan with this name',
    missing: 'There is no such plan',
    orderDuringWorkout: 'The order cannot be changed during a workout',
    inWorkout: 'This plan is in the current workout',
    cannotAddExercise: 'This exercise cannot be added',
    exerciseAlreadyIn: 'This exercise is already in the plan',
  },

  activity: {
    name: 'Enter a name for the activity',
    nameTaken: 'There is already an activity with this name',
    chooseDay: 'Choose at least one day',
    duration: 'Time: a number of minutes ≥ 1',
    missing: 'There is no such activity',
  },

  queue: {
    finishWorkoutFirst: 'Finish the workout first',
    noPlanWithDay: 'No plan has a day',
  },

  workout: {
    load: 'Enter the weight',
    seconds: 'Enter the seconds (a whole number)',
    reps: 'Enter the reps (a whole number)',
    alreadyActive: 'A workout is already in progress',
    noneActive: 'No workout in progress',
    paused: 'The workout is paused. Resume it first',
    missing: 'There is no such workout',
    exerciseMissing: 'There is no such exercise in this workout',
    setMissing: 'There is no such set',
    tooManySets: 'Too many sets',
    onlyDiscard: 'A workout in progress can only be discarded',
    wrongSet: 'The result of the set is not valid',
    noResults: 'Enter the results of at least one exercise',
  },

  body: {
    measurementMissing: 'There is no such measurement',
  },

  goal: {
    chooseMetric: 'Choose a measurement first',
    targetSameAsStart: 'The target must differ from the start',
    startInFuture: 'The start date cannot be in the future',
    endNotInFuture: 'The goal date must be in the future',
    endBeforeStart: 'The goal date must be after the start date',
    missing: 'There is no goal',
    setFirst: 'Set a goal first',
  },

  photo: {
    choose: 'Choose a photo',
    missing: 'There is no such photo',
    wrongPose: 'Wrong view',
    notSupported: 'Images are not supported here',
    notSaved: 'The photo could not be saved',
    notRead: 'The photo could not be read',
  },

  backup: {
    fileName: (date) => `trening-backup-${date}.zip`,
    fileNotRead: 'The file could not be read.',
    wouldBeTooBig: (size) => `The backup would be too big (${size}). Delete some older photos and try again.`,
    tooBig: (size, max) => `The file is too big (${size}). A backup can have at most ${max}.`,
    tooMuchData: 'The file has too much data in it. It is not a backup from this app.',
    notZip: 'This is not a backup file (the .zip archive cannot be opened), or it is damaged.',
    noJson: 'There is no backup.json in the file. It is not a backup from this app.',
    badJson: 'The backup file is damaged (backup.json).',
    notOurs: 'This is not a backup from this app.',
    newerApp: 'The backup comes from a newer version of the app. Update the app and try again.',
    damaged: 'The backup file is damaged.',
    noTable: (table) => `The backup file is damaged (no table ${table}).`,
    badRow: (table, row) => `The backup file is damaged (${table}, row ${row}).`,
    badField: (table, row, field) => `The backup file is damaged (${table}, row ${row}, field ${field}).`,
    photoMissing: (date) => `The photo from ${date} is missing in the backup.`,
    photoDamaged: (date) => `The photo from ${date} in the backup is damaged.`,
  },

  planFile: {
    tooBig: 'The file is too big. A plan can have at most 5 MB.',
    hasErrors: 'The file has errors. Correct them before importing',
    noTables: 'No table of plans or activities found',
    missingColumns: (columns) => `Columns missing in the table of plans: ${columns}`,
    noName: 'The name of the plan or the exercise is missing',
    nameTooLong: 'The name of the plan or the exercise is too long',
    onlyNote: (name) => `The name of the exercise is missing: “${name}” is only a note`,
    unknownType: (type) => `unknown type “${type}” (use ciężar, wspomaganie, powtórzenia or czas)`,
    wrongLimit: (limit) => `wrong limit “${limit}” (e.g. 8-12 or 30-45 s)`,
    lowerAboveUpper: 'the lower limit is above the upper one',
    lowerBelowOne: 'the lower limit must be at least 1',
    wrongIncrement: (increment) => `wrong step “${increment}” (e.g. 2.5 kg)`,
    incrementAboveZero: 'the step must be above 0',
    wrongSets: (sets, min, max) => `wrong number of sets “${sets}” (from ${min} to ${max})`,
    wrongRest: (rest) => `wrong rest “${rest}” (e.g. 150 s)`,
    restTooLong: (rest, maxMinutes) => `the rest “${rest}” is too long (at most ${maxMinutes} min)`,
    otherSettings: (name) => `${name}: different settings than earlier in the file, the first ones were used`,
    exerciseTwice: (name, plan) => `${name}: this exercise is already in the plan “${plan}”`,
    unknownDay: (day) => `Unknown day “${day}”`,
    noActivityName: 'The name of the activity is missing',
    activityNameTooLong: 'The name of the activity is too long',
    activityUnknownDay: (name, day) => `${name}: unknown day “${day}”`,
    activityWrongTime: (name, time) => `${name}: wrong time “${time}” (e.g. 35 min)`,
    daysOfUnknownPlan: (plan) => `Days: there is no plan “${plan}” in the file`,
  },

  planChanges: {
    types: { weight: 'weight', assisted: 'assistance', bodyweight: 'reps', time: 'time' },
    type: (from, to) => `type ${from} → ${to}`,
    limit: (from, to) => `limit ${from} → ${to}`,
    increment: (from, to) => `step ${from} → ${to} kg`,
    oneSided: 'now one-sided',
    bothSides: 'now both sides',
    startLoad: (load) => `starting weight → ${load} kg`,
    restored: 'restored from the archive',
  },
};
