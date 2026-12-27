import { useState, type ReactNode } from 'react';
import { PlanTab } from './screens/plan/PlanTab';
import { ProgressScreen } from './screens/ProgressScreen';
import { SettingsScreen, settingsTitle, type SettingsPage } from './screens/SettingsScreen';
import { StartSheet } from './screens/StartSheet';
import { TrainingScreen } from './screens/TrainingScreen';
import { ActiveWorkout } from './screens/workout/ActiveWorkout';
import { WorkoutSummary } from './screens/workout/WorkoutSummary';
import { applyUpdate, useTrainingHome, useUpdateReady } from '../core';
import { applyTheme, useTheme } from './theme';
import { TitleContext } from './title';

type Tab = 'today' | 'plans' | 'progress' | 'settings';

const TITLES: Record<Tab, string> = { today: 'Dziś', plans: 'Plany', progress: 'Postępy', settings: 'Ustawienia' };

export function App() {
  // An unfinished workout is resumed by itself (e.g. after closing the app); without one,
  // 'workout' shows the start screen.
  const [place, setPlace] = useState<Tab | 'workout'>('workout');
  const [summaryId, setSummaryId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [settings, setSettings] = useState<SettingsPage>('list');
  const [progressExercise, setProgressExercise] = useState<string | null>(null);
  // Name of a page opened inside a tab (see useTitle).
  const [pageTitle, setPageTitle] = useState<string | null>(null);
  const theme = useTheme();
  const updateReady = useUpdateReady();
  const home = useTrainingHome();
  // Tapping Postępy always shows its start page (remount), even from a workout opened inside.
  const [progressKey, setProgressKey] = useState(0);

  const active = home?.activeWorkout ?? null;
  const inWorkout = place === 'workout' && (summaryId !== null || active !== null);
  const tab: Tab = place === 'workout' ? 'today' : place;

  function open(next: Tab | 'workout') {
    setPlace(next);
    setSummaryId(null);
    setStarting(false);
    setSettings('list');
    if (next === 'progress') {
      setProgressExercise(null);
      setProgressKey((k) => k + 1);
    }
  }

  const tabButton = (id: Tab, icon: ReactNode) => (
    <button aria-current={!inWorkout && tab === id ? 'page' : undefined} onClick={() => open(id)}>
      {icon}
      {TITLES[id]}
    </button>
  );

  return (
    <TitleContext value={setPageTitle}>
      <main className="app">
        <header className="topbar">
          <h1>{inWorkout ? 'Trening' : tab === 'settings' ? settingsTitle(settings) : (pageTitle ?? TITLES[tab])}</h1>
          <button
            className="icon-btn"
            aria-label={theme === 'dark' ? 'Włącz jasny motyw' : 'Włącz ciemny motyw'}
            onClick={() => applyTheme(theme === 'dark' ? 'light' : 'dark')}
          >
            {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
          </button>
        </header>
        {updateReady && (
          <div className="notice update" role="status">
            <span>Dostępna nowa wersja aplikacji.</span>
            <button className="btn small-btn" onClick={applyUpdate}>
              Zaktualizuj
            </button>
          </div>
        )}
        {place === 'workout' && !home ? null : inWorkout && summaryId ? (
          <WorkoutSummary sessionId={summaryId} onClose={() => open('today')} />
        ) : inWorkout && active ? (
          <ActiveWorkout session={active} onFinished={setSummaryId} onLeave={() => open('today')} />
        ) : tab === 'settings' ? (
          <SettingsScreen page={settings} onPage={setSettings} />
        ) : tab === 'today' ? (
          <TrainingScreen
            onOpenBackup={() => {
              open('settings');
              setSettings('backup');
            }}
            onOpenWorkout={() => open('workout')}
          />
        ) : tab === 'plans' ? (
          <PlanTab />
        ) : (
          <ProgressScreen
            key={progressKey}
            exerciseId={progressExercise}
            onExerciseChange={setProgressExercise}
            onStart={() => open('today')}
          />
        )}
      </main>
      {/* Not in a workout: only its own buttons there; "Więcej" has the way out. */}
      {!(inWorkout && !summaryId) && (
        <nav className="tabbar" aria-label="Zakładki">
          {tabButton('plans', <ListIcon />)}
          {tabButton('today', <HomeIcon />)}
          <button
            className="start-round"
            aria-label={active ? 'Wróć do treningu' : 'Wybierz trening'}
            onClick={() => (active ? open('workout') : setStarting(true))}
          >
            <PlayIcon />
          </button>
          {tabButton('progress', <ChartIcon />)}
          {tabButton('settings', <GearIcon />)}
        </nav>
      )}
      {starting && home && (
        <StartSheet home={home} onStarted={() => open('workout')} onOpenPlans={() => open('plans')} onClose={() => setStarting(false)} />
      )}
    </TitleContext>
  );
}

/* The icon shows the theme a tap switches to. */
function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}

function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

function HomeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 11l9-8 9 8M5.5 9v11.5h13V9M10 20.5v-6h4v6" />
    </svg>
  );
}

function ListIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />
    </svg>
  );
}

function ChartIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 20h16M7 16v-4M12 16V5M17 16V9" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 5.5v13l10.5-6.5z" />
    </svg>
  );
}
