# Publishing and installing on an iPhone

The app is an ordinary web page that you add to the home screen. GitHub Pages publishes **only the
built app** (`dist`). Your data and photos never go there — they are only on the phone.

The app is in Polish and English, chosen on the first launch. The names of its buttons are given in Polish.

## 1. Publishing (once)

1. On GitHub: repository → **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. Push your changes to the `main` branch. The **CI** workflow checks everything (security scan,
   tests) and only then publishes the app (the `deploy` job).
3. The app's address: `https://<user-name>.github.io/<repository-name>/`
   (also shown in the **Actions** tab, at the `deploy` job).

Every later push to `main` publishes a new version — only if all tests passed.

## 2. Installing on an iPhone

1. Open the app's address in **Safari** (not in another browser — only Safari can add the app to
   the home screen with all its features).
2. Tap **Share** (the square with an arrow) → **Add to Home Screen** → **Add**.
3. From now on open the app **with its home screen icon**. It runs full screen and without the
   internet (after the first launch).

## 3. Moving data from a test version

The app on the home screen has **its own, separate data** — it does not see what was entered in
Safari or in the test version (`npm run dev`). To move the data:

1. In the test version: **Ustawienia → Kopia zapasowa → Eksportuj kopię** → **Save to Files**.
2. In the app on the home screen: **Ustawienia → Kopia zapasowa → Przywróć z kopii…** → choose the
   file → check the summary → **Zastąp moje dane**.

## 4. Important

- **Removing the icon from the home screen deletes all the app's data.** Make a backup first.
- **Backup:** the app reminds you if the last one was more than 30 days ago. Save the file in Files
  or on iCloud Drive — it is kept only where you save it.
- **Updates:** after a new version is published the app shows a window „Dostępna nowa wersja
  aplikacji!” → **Zaktualizuj** (never during a workout). After **Później** an orange „!” stays at
  Ustawienia; update there under **Aktualizacje**. Your data stays (an update changes only the app's code).
- **Offline:** after the first launch the app works without the internet (e.g. in airplane mode).
