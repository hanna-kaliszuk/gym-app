# Format pliku planu (`.md`)

Aplikacja nie ma wbudowanego planu. Plan importuje się z pliku Markdown:
**Trening → „Importuj plan z pliku .md”** (pierwsze uruchomienie) albo **Ustawienia → Plan z pliku**.
Przed zapisem aplikacja pokazuje podgląd zmian.

Plik może mieć trzy tabele. Kolejność i nagłówki sekcji (`##`) nie mają znaczenia — tabela jest
rozpoznawana po nagłówkach kolumn. Wielkość liter i polskie znaki w nagłówkach, dniach i typach są
dowolne.

## 1. Plany (wymagana)

| Kolumna | Przykład | Znaczenie |
|---|---|---|
| Plan | `Góra` | nazwa planu; wiersze z tą samą nazwą tworzą jeden plan, w kolejności z pliku |
| Ćwiczenie | `Goblet squat (start ok. 16 kg)` | nazwa (po angielsku) + opcjonalne dopiski |
| Serie | `3` | liczba serii w tym planie |
| Limit | `8-12` lub `40-60 s` | dolny i górny limit powtórzeń (albo sekund) |
| Skok | `2,5 kg` | skok progresji |
| Typ | `ciężar` | `ciężar`, `wspomaganie`, `powtórzenia` (bez ciężaru) albo `czas` |
| Przerwa | `90 s` | sugerowana przerwa: `90 s`, `90`, `2 min` albo `2:00` |

Dopiski w nazwie ćwiczenia (usuwane z nazwy):
- `(jednostronne)` — ćwiczenie jednostronne,
- `(start ok. 16 kg)` — ciężar startowy, wpisany w pierwszym treningu.

Inne nawiasy, np. `(DL)`, zostają częścią nazwy.

To samo ćwiczenie w kilku planach to **jedno** ćwiczenie ze wspólną historią. Limity i skok należą do
ćwiczenia (obowiązują pierwsze z pliku), a serie i przerwa — do planu.

## 2. Dni (opcjonalna)

| Plan | Dzień |
|---|---|
| Góra | poniedziałek |

Plany z dniem tworzą kolejkę w kolejności dni tygodnia (od poniedziałku). Plan bez dnia można
uruchomić ręcznie i nie przesuwa on kolejki.

## 3. Aktywności (opcjonalna)

| Dzień | Aktywność | Czas |
|---|---|---|
| wtorek | Yoga | 30 min |

Aktywności do odhaczenia, bez timera. Ta sama aktywność w kilku dniach to jeden wpis z kilkoma dniami.

## Ponowny import

- Ćwiczenia są dopasowywane po nazwie: historia zostaje, limity i skok się aktualizują.
- Plany o tej samej nazwie dostają nową listę ćwiczeń.
- Nowe plany, ćwiczenia i aktywności są dodawane.
- **Nic nie jest usuwane.**

## Pełny przykład

Zmyślony plan: [`tests/fixtures/example-plan.md`](../tests/fixtures/example-plan.md).
