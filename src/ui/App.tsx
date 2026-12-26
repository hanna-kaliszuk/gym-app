import { useState } from 'react';
import { PlanTab } from './screens/plan/PlanTab';
import { ProgressScreen } from './screens/ProgressScreen';
import { SettingsScreen, settingsTitle, type SettingsPage } from './screens/SettingsScreen';
import { TrainingScreen } from './screens/TrainingScreen';
import { applyUpdate, useUpdateReady } from '../core';
import { applyTheme, useTheme } from './theme';
import { TitleContext } from './title';

type Tab = 'plan' | 'training' | 'progress';

const TABS: { id: Tab; label: string }[] = [
  { id: 'plan', label: 'Plan' },
  { id: 'training', label: 'Trening' },
  { id: 'progress', label: 'Postępy' },
];

const TITLES: Record<Tab, string> = { plan: 'Plan', training: 'Trening', progress: 'Postępy' };

export function App() {
  const [tab, setTab] = useState<Tab>('training');
  const [settings, setSettings] = useState<SettingsPage | null>(null);
  const [progressExercise, setProgressExercise] = useState<string | null>(null);
  // Name of a page opened inside a tab (see useTitle).
  const [pageTitle, setPageTitle] = useState<string | null>(null);
  const theme = useTheme();
  const updateReady = useUpdateReady();
  // Tapping Postępy always shows its start page (remount), even from a workout opened inside.
  const [progressKey, setProgressKey] = useState(0);

  return (
    <TitleContext value={setPageTitle}>
      <main className="app">
        <header className="topbar">
          <h1>{settings ? settingsTitle(settings) : (pageTitle ?? TITLES[tab])}</h1>
          <div className="topbar-actions">
            <button
              className="icon-btn"
              aria-label={theme === 'dark' ? 'Włącz jasny motyw' : 'Włącz ciemny motyw'}
              onClick={() => applyTheme(theme === 'dark' ? 'light' : 'dark')}
            >
              {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
            </button>
            <button
              className="icon-btn"
              aria-label={settings ? 'Zamknij ustawienia' : 'Ustawienia'}
              onClick={() => setSettings(settings ? null : 'list')}
            >
              {settings ? <CloseIcon /> : <GearIcon />}
            </button>
          </div>
        </header>
        {updateReady && (
          <div className="notice update" role="status">
            <span>Dostępna nowa wersja aplikacji.</span>
            <button className="btn small-btn" onClick={applyUpdate}>
              Zaktualizuj
            </button>
          </div>
        )}
        {settings ? (
          <SettingsScreen page={settings} onPage={setSettings} />
        ) : tab === 'training' ? (
          <TrainingScreen
            onOpenExercise={(id) => {
              setProgressExercise(id);
              setTab('progress');
            }}
            onOpenSettings={() => setSettings('list')}
            onOpenBackup={() => setSettings('backup')}
          />
        ) : tab === 'plan' ? (
          <PlanTab />
        ) : (
          <ProgressScreen
            key={progressKey}
            exerciseId={progressExercise}
            onExerciseChange={setProgressExercise}
            onStart={() => setTab('training')}
          />
        )}
      </main>
      <nav className="tabbar" aria-label="Zakładki">
        {TABS.map((t) => (
          <button
            key={t.id}
            aria-current={!settings && tab === t.id ? 'page' : undefined}
            onClick={() => {
              setTab(t.id);
              setSettings(null);
              if (t.id === 'progress') {
                setProgressExercise(null);
                setProgressKey((k) => k + 1);
              }
            }}
          >
            {t.label}
          </button>
        ))}
      </nav>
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

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}
