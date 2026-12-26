# Publikacja i instalacja na iPhonie

Aplikacja to zwykła strona internetowa, którą dodaje się do ekranu głównego. GitHub Pages
publikuje **tylko zbudowaną aplikację** (`dist`). Twoje dane i zdjęcia nigdy tam nie trafiają —
są wyłącznie w telefonie.

## 1. Publikacja (jednorazowo)

1. Na GitHubie: repozytorium → **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. Wypchnij zmiany na gałąź `main`. Workflow **CI** sprawdza wszystko (skan bezpieczeństwa, testy)
   i dopiero wtedy publikuje aplikację (zadanie `deploy`).
3. Adres aplikacji: `https://<nazwa-użytkownika>.github.io/<nazwa-repozytorium>/`
   (widać go też w zakładce **Actions** przy zadaniu `deploy`).

Każde kolejne wypchnięcie na `main` publikuje nową wersję — tylko jeśli wszystkie testy przeszły.

## 2. Instalacja na iPhonie

1. Otwórz adres aplikacji w **Safari** (nie w innej przeglądarce — tylko Safari umie dodać
   aplikację do ekranu głównego ze wszystkimi funkcjami).
2. Stuknij **Udostępnij** (kwadrat ze strzałką) → **Dodaj do ekranu początkowego** → **Dodaj**.
3. Od teraz otwieraj aplikację **ikoną z ekranu głównego**. Działa na pełnym ekranie i bez
   internetu (po pierwszym uruchomieniu).

## 3. Przeniesienie danych z wersji testowej

Aplikacja na ekranie głównym ma **własne, osobne dane** — nie widzi tego, co wpisano w Safari ani
w wersji testowej (`npm run dev`). Żeby przenieść dane:

1. W wersji testowej: **Ustawienia → Kopia zapasowa → Eksportuj kopię** → **Zapisz w Plikach**.
2. W aplikacji z ekranu głównego: **Ustawienia → Kopia zapasowa → Przywróć z kopii…** → wybierz
   plik → sprawdź podsumowanie → **Zastąp moje dane**.

## 4. Ważne

- **Usunięcie ikony z ekranu głównego usuwa wszystkie dane aplikacji.** Przed usunięciem zrób kopię.
- **Kopia zapasowa:** aplikacja przypomina o niej, jeśli ostatnia była ponad 30 dni temu. Plik
  zapisz w Plikach lub na iCloud Drive — w telefonie zostaje tylko tam, gdzie go zapiszesz.
- **Aktualizacje:** po publikacji nowej wersji aplikacja pokaże „Dostępna nowa wersja” →
  **Zaktualizuj**. Dane zostają (aktualizacja zmienia tylko kod aplikacji).
- **Offline:** po pierwszym otwarciu aplikacja działa bez internetu (np. w trybie samolotowym).
