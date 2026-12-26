/**
 * What changed in each published version, newest first — shown by "Sprawdź aktualizacje".
 * Add an entry (new `version`, Polish, user-facing) with every change that gets published.
 * The build copies this into `version.json`, which the installed app compares with its own.
 */
export interface Release {
  /** Unique, increasing: date + number of the release that day. */
  version: string;
  /** 'YYYY-MM-DD' */
  date: string;
  changes: string[];
}

export const CHANGELOG: Release[] = [
  {
    version: '2026-12-26.6',
    date: '2026-12-26',
    changes: [
      'Nowy wygląd: cieplejsze kolory, lepszy kontrast i większe przyciski, w jasnym i ciemnym motywie.',
      'Trening: główny przycisk zawsze w tym samym miejscu, szybszy wpis ciężaru i powtórzeń, wyniki z ostatniego razu obok dzisiejszych.',
      'Postępy zaczynają się od przeglądu: cel na ten tydzień, kalendarz, liczba treningów i nowe rekordy.',
      'Kalendarz: tydzień, miesiąc, 3 miesiące lub rok. Stuknij zielony dzień, żeby zobaczyć trening.',
      'Szczegóły ćwiczenia: wykres i historia z wybranego okresu.',
      'Jasny lub ciemny motyw zmienisz ikoną u góry, obok ustawień.',
    ],
  },
  {
    version: '2026-12-26.5',
    date: '2026-12-26',
    changes: [
      'Naprawa: po aktualizacji aplikacja mogła pokazywać pusty ekran. Teraz naprawia się sama po otwarciu (dane zostają), a niepełna aktualizacja nie zostanie zainstalowana.',
    ],
  },
  {
    version: '2026-12-26.4',
    date: '2026-12-26',
    changes: [
      'Edycja zdjęć: stuknij zdjęcie, żeby zmienić ujęcie lub datę, podmienić je na inne albo usunąć.',
    ],
  },
  {
    version: '2026-12-26.3',
    date: '2026-12-26',
    changes: [
      'Pauza treningu: zatrzymuje wszystkie zegary, czas pauzy nie wlicza się do treningu, serii ani przerw.',
      'Ustawienia → „Sprawdź aktualizacje”: pokazuje, co nowego, i instaluje nową wersję.',
    ],
  },
  {
    version: '2026-12-26.2',
    date: '2026-12-26',
    changes: [
      'Usuwanie zakończonego treningu (np. zakończonego przez pomyłkę).',
      'Postępy → Treningi: lista wszystkich zakończonych treningów.',
    ],
  },
  {
    version: '2026-12-26.1',
    date: '2026-12-26',
    changes: ['Pierwsza wersja: plany, trening, postępy, zdjęcia, kopia zapasowa, działanie offline.'],
  },
];

export const CURRENT = CHANGELOG[0]!;

/** Releases newer than `version` (all listed ones if it is unknown), newest first. */
export function changesSince(remote: Release[], version: string): Release[] {
  const i = remote.findIndex((r) => r.version === version);
  return i === -1 ? remote : remote.slice(0, i);
}
