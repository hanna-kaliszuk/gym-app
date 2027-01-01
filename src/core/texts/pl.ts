/** Polish texts of the core: messages for the user, names of days and measurements. */
export const pl = {
  /** In the manifest: the name under the icon. */
  app: { name: 'Trening', description: 'Dziennik treningowy offline' },

  /** How names are put in order. */
  locale: 'pl-PL',
  /** In numbers: 42,5. */
  decimalMark: ',',

  /** Monday first. */
  weekdays: ['poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota', 'niedziela'] as readonly string[],

  metrics: { weight: 'Waga ciała', waist: 'Talia', hips: 'Biodra', thigh: 'Udo', arm: 'Biceps' },

  /** What the user typed or chose is wrong, or cannot be done right now. */
  errors: {
    aboveZero: 'Wpisz liczbę większą od 0',
    valueAboveZero: 'Wartość musi być większa od 0',
    chooseDate: 'Wybierz datę',
    wrongDate: 'Zła data',
    invalidDate: 'Nieprawidłowa data',
    dayNotYet: 'Ten dzień jeszcze nie nadszedł',
    minutes: 'Wpisz czas w minutach',
  },

  exercise: {
    name: 'Podaj nazwę',
    nameTaken: 'Ćwiczenie o tej nazwie już istnieje',
    lower: 'Dolny limit: liczba całkowita ≥ 1',
    upper: 'Górny limit: liczba całkowita ≥ 1',
    upperBelowLower: 'Górny limit nie może być mniejszy od dolnego',
    increment: 'Skok musi być większy od 0',
    startLoad: 'Ciężar startowy nie może być ujemny',
    missing: 'Nie ma takiego ćwiczenia',
    inWorkout: 'To ćwiczenie jest w trwającym treningu',
  },

  plan: {
    name: 'Podaj nazwę planu',
    nameInArchive: 'Plan o tej nazwie jest w Archiwum',
    nameTaken: 'Plan o tej nazwie już istnieje',
    missing: 'Nie ma takiego planu',
    orderDuringWorkout: 'Kolejności nie można zmieniać podczas treningu',
    inWorkout: 'Ten plan jest w trakcie treningu',
    cannotAddExercise: 'Nie można dodać tego ćwiczenia',
    exerciseAlreadyIn: 'To ćwiczenie już jest w planie',
  },

  activity: {
    name: 'Podaj nazwę aktywności',
    nameTaken: 'Aktywność o tej nazwie już istnieje',
    chooseDay: 'Wybierz co najmniej jeden dzień',
    duration: 'Czas: liczba minut ≥ 1',
    missing: 'Nie ma takiej aktywności',
  },

  queue: {
    finishWorkoutFirst: 'Najpierw zakończ trening',
    noPlanWithDay: 'Żaden plan nie ma dnia',
  },

  workout: {
    load: 'Wpisz ciężar',
    seconds: 'Wpisz sekundy (liczba całkowita)',
    reps: 'Wpisz powtórzenia (liczba całkowita)',
    alreadyActive: 'Trening jest już w toku',
    noneActive: 'Brak aktywnego treningu',
    paused: 'Trening jest wstrzymany — najpierw wznów',
    missing: 'Nie ma takiego treningu',
    exerciseMissing: 'Nie ma takiego ćwiczenia w treningu',
    setMissing: 'Nie ma takiej serii',
    tooManySets: 'Za dużo serii',
    onlyDiscard: 'Trwający trening można tylko odrzucić',
    wrongSet: 'Nieprawidłowy wynik serii',
    noResults: 'Wpisz wyniki co najmniej jednego ćwiczenia',
  },

  body: {
    measurementMissing: 'Nie ma takiego pomiaru',
  },

  goal: {
    chooseMetric: 'Najpierw wybierz pomiar',
    targetSameAsStart: 'Wartość docelowa musi różnić się od początkowej',
    startInFuture: 'Data startu nie może być z przyszłości',
    endNotInFuture: 'Data realizacji celu musi dotyczyć przyszłości',
    endBeforeStart: 'Data celu musi być po dacie startu',
    missing: 'Nie ma celu',
    setFirst: 'Najpierw ustaw cel',
  },

  photo: {
    choose: 'Wybierz zdjęcie',
    missing: 'Nie ma takiego zdjęcia',
    wrongPose: 'Złe ujęcie',
    notSupported: 'Brak obsługi obrazów',
    notSaved: 'Nie udało się zapisać zdjęcia',
    notRead: 'Nie udało się odczytać zdjęcia',
  },

  backup: {
    fileName: (date: string) => `trening-kopia-${date}.zip`,
    fileNotRead: 'Nie udało się odczytać pliku.',
    wouldBeTooBig: (size: string) => `Kopia byłaby za duża (${size}). Usuń część starszych zdjęć i spróbuj ponownie.`,
    tooBig: (size: string, max: string) => `Plik jest za duży (${size}). Kopia może mieć najwyżej ${max}.`,
    tooMuchData: 'Plik zawiera za dużo danych — to nie jest kopia z tej aplikacji.',
    notZip: 'To nie jest plik kopii (nie da się otworzyć archiwum .zip) albo jest uszkodzony.',
    noJson: 'W pliku brakuje backup.json — to nie jest kopia z tej aplikacji.',
    badJson: 'Plik kopii jest uszkodzony (backup.json).',
    notOurs: 'To nie jest kopia z tej aplikacji.',
    newerApp: 'Kopia pochodzi z nowszej wersji aplikacji. Zaktualizuj aplikację i spróbuj ponownie.',
    damaged: 'Plik kopii jest uszkodzony.',
    noTable: (table: string) => `Plik kopii jest uszkodzony (brak tabeli ${table}).`,
    badRow: (table: string, row: number) => `Plik kopii jest uszkodzony (${table}, wiersz ${row}).`,
    badField: (table: string, row: number, field: string) => `Plik kopii jest uszkodzony (${table}, wiersz ${row}, pole ${field}).`,
    photoMissing: (date: string) => `W kopii brakuje pliku zdjęcia z ${date}.`,
    photoDamaged: (date: string) => `Zdjęcie z ${date} w kopii jest uszkodzone.`,
  },

  /** A plan from a .md file. The words the file itself is written with are its format: see planMarkdown.ts. */
  planFile: {
    tooBig: 'Plik jest za duży. Plan może mieć najwyżej 5 MB.',
    hasErrors: 'Plik zawiera błędy — popraw je przed importem',
    noTables: 'Nie znaleziono tabeli planów ani aktywności',
    missingColumns: (columns: string) => `Brak kolumn w tabeli planów: ${columns}`,
    noName: 'Brak nazwy planu lub ćwiczenia',
    nameTooLong: 'Za długa nazwa planu lub ćwiczenia',
    onlyNote: (name: string) => `Brak nazwy ćwiczenia: „${name}” to sam dopisek`,
    unknownType: (type: string) => `nieznany typ „${type}” (ciężar, wspomaganie, powtórzenia, czas)`,
    wrongLimit: (limit: string) => `zły limit „${limit}” (np. 8-12 albo 30-45 s)`,
    lowerAboveUpper: 'dolny limit większy od górnego',
    lowerBelowOne: 'dolny limit musi być co najmniej 1',
    wrongIncrement: (increment: string) => `zły skok „${increment}” (np. 2,5 kg)`,
    incrementAboveZero: 'skok musi być większy od 0',
    wrongSets: (sets: string, min: number, max: number) => `zła liczba serii „${sets}” (od ${min} do ${max})`,
    wrongRest: (rest: string) => `zła przerwa „${rest}” (np. 150 s)`,
    restTooLong: (rest: string, maxMinutes: number) => `za długa przerwa „${rest}” (najwyżej ${maxMinutes} min)`,
    otherSettings: (name: string) => `${name}: inne ustawienia niż wcześniej w pliku — użyto pierwszych`,
    exerciseTwice: (name: string, plan: string) => `${name}: to ćwiczenie jest już w planie „${plan}”`,
    unknownDay: (day: string) => `Nieznany dzień „${day}”`,
    noActivityName: 'Brak nazwy aktywności',
    activityNameTooLong: 'Za długa nazwa aktywności',
    activityUnknownDay: (name: string, day: string) => `${name}: nieznany dzień „${day}”`,
    activityWrongTime: (name: string, time: string) => `${name}: zły czas „${time}” (np. 35 min)`,
    daysOfUnknownPlan: (plan: string) => `Dni: nie ma planu „${plan}” w pliku`,
  },

  /** What an import changes in an exercise the app already has. */
  planChanges: {
    types: { weight: 'ciężar', assisted: 'wspomaganie', bodyweight: 'powtórzenia', time: 'czas' },
    type: (from: string, to: string) => `typ ${from} → ${to}`,
    limit: (from: string, to: string) => `limit ${from} → ${to}`,
    increment: (from: number, to: number) => `skok ${from} → ${to} kg`,
    oneSided: 'teraz jednostronne',
    bothSides: 'teraz obustronne',
    startLoad: (load: number) => `ciężar startowy → ${load} kg`,
    restored: 'przywrócone z archiwum',
  },
};
