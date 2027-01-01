import { useEffect, useState, type ReactNode } from 'react';
import { CrossIcon, ExclamationIcon, OneLineTitle, PencilIcon, PlayIcon, TickWindow } from './components';
import { FirstLaunch } from './screens/FirstLaunch';
import { PlanTab } from './screens/plan/PlanTab';
import { ProgressScreen, type ProgressSection } from './screens/ProgressScreen';
import { SettingsScreen, settingsTitle, type SettingsPage } from './screens/SettingsScreen';
import { StartSheet } from './screens/StartSheet';
import { TrainingScreen } from './screens/TrainingScreen';
import { ActiveWorkout } from './screens/workout/ActiveWorkout';
import { WorkoutSummary } from './screens/workout/WorkoutSummary';
import { useBodyReminders, useTrainingHome, useUpdateReady } from '../core';
import { useNow } from './hooks';
import { applyTheme, useTheme } from './theme';
import { ShellProvider, useShellState } from './shell';
import { TitleContext, type PageTitle } from './title';
import { UpdateWindow } from './UpdateWindow';
import { T } from './texts';

type Tab = 'today' | 'plans' | 'progress' | 'settings';

const TITLES: Record<Tab, string> = { today: T.nav.today, plans: T.nav.plans, progress: T.nav.progress, settings: T.nav.settings };

export function App() {
  return (
    <FirstLaunch>
      <Screens />
    </FirstLaunch>
  );
}

function Screens() {
  // An unfinished workout is resumed by itself (e.g. after closing the app); without one,
  // 'workout' shows the start screen.
  const [place, setPlace] = useState<Tab | 'workout'>('workout');
  const [summaryId, setSummaryId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [settings, setSettings] = useState<SettingsPage>('list');
  // Just after „Wyzeruj dane”: a window over „Dziś” says that it is done.
  const [wiped, setWiped] = useState(false);
  // Name of a page opened inside a tab (see useTitle).
  const [pageTitle, setPageTitle] = useState<PageTitle | null>(null);
  const { shell, unsaved, whole, ui: shellUi } = useShellState();
  const theme = useTheme();
  const updateReady = useUpdateReady();
  const home = useTrainingHome();
  // The app can stay open overnight: a reminder may come due.
  useNow(60_000);
  const reminders = useBodyReminders();
  // Tapping Dziś, Plany or Postępy always shows its start page (remount), even from a page opened inside.
  const [todayKey, setTodayKey] = useState(0);
  const [plansKey, setPlansKey] = useState(0);
  const [progressKey, setProgressKey] = useState(0);

  const [progressFirst, setProgressFirst] = useState<ProgressSection>('training');

  const active = home?.activeWorkout ?? null;
  const inWorkout = place === 'workout' && (summaryId !== null || active !== null);
  const tab: Tab = place === 'workout' ? 'today' : place;

  // „Później” holds until the app is opened again; then only the mark at Ustawienia is left.
  const [updateLater, setUpdateLater] = useState(false);
  // Ustawienia → Aktualizacje offers the update itself.
  const onUpdatesPage = tab === 'settings' && settings === 'updates';
  useEffect(() => {
    if (updateReady && onUpdatesPage) setUpdateLater(true);
  }, [updateReady, onUpdatesPage]);
  const updateMark = updateReady && updateLater;

  const due = { measurements: !!reminders?.measurements.due, photos: !!reminders?.photos.due };
  const dueMark = (due.measurements || due.photos) && T.nav.due(due.measurements, due.photos);

  function open(next: Tab | 'workout') {
    setPlace(next);
    setSummaryId(null);
    setStarting(false);
    setWiped(false);
    setSettings('list');
    setProgressFirst('training');
    if (next === 'today') setTodayKey((k) => k + 1);
    if (next === 'plans') {
      setPlansKey((k) => k + 1);
      window.scrollTo(0, 0);
    }
    if (next === 'progress') setProgressKey((k) => k + 1);
  }

  /** `mark`: what the exclamation mark at the icon means, for a screen reader. */
  const tabButton = (id: Tab, icon: ReactNode, mark: string | false = false) => (
    <button
      aria-current={tab === id ? 'page' : undefined}
      aria-label={mark ? `${TITLES[id]}, ${mark}` : undefined}
      onClick={() => shell.leave(() => open(id))}
    >
      <span className="tab-icon">
        {icon}
        {mark && (
          <span className="tab-mark">
            <ExclamationIcon />
          </span>
        )}
      </span>
      {TITLES[id]}
    </button>
  );

  return (
    <ShellProvider value={shell}>
      <TitleContext value={setPageTitle}>
        <main className="app">
          <header className="topbar">
            <div className="title-line">
              {inWorkout || pageTitle ? (
                <h1>{inWorkout ? T.nav.workout : pageTitle?.title}</h1>
              ) : (
                <OneLineTitle>{tab === 'settings' ? settingsTitle(settings) : TITLES[tab]}</OneLineTitle>
              )}
              {!inWorkout && pageTitle?.onRename && (
                <button className="icon-btn" aria-label={T.nav.rename} onClick={pageTitle.onRename}>
                  <PencilIcon />
                </button>
              )}
            </div>
            <div className="top-actions">
              {whole ? (
                whole.onClose && (
                  <button className="icon-btn close-page" aria-label={T.common.close} onClick={whole.onClose}>
                    <CrossIcon />
                  </button>
                )
              ) : (
                <button
                  className="icon-btn"
                  aria-label={theme === 'dark' ? T.nav.lightTheme : T.nav.darkTheme}
                  onClick={() => applyTheme(theme === 'dark' ? 'light' : 'dark')}
                >
                  {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
                </button>
              )}
            </div>
          </header>
          {place === 'workout' && !home ? null : inWorkout && summaryId ? (
            <WorkoutSummary sessionId={summaryId} onClose={() => open('today')} />
          ) : inWorkout && active ? (
            <ActiveWorkout session={active} onFinished={setSummaryId} />
          ) : tab === 'settings' ? (
            <SettingsScreen
              page={settings}
              onPage={setSettings}
              onReset={() => {
                open('today');
                setWiped(true);
              }}
            />
          ) : tab === 'today' ? (
            <>
              {wiped && <WipedWindow onClose={() => setWiped(false)} />}
              <TrainingScreen
                key={todayKey}
                onOpenBackup={() => {
                  open('settings');
                  setSettings('backup');
                }}
                onOpenWorkout={() => open('workout')}
                onOpenGoal={() => {
                  open('progress');
                  setProgressFirst('goal');
                  window.scrollTo(0, 0);
                }}
              />
            </>
          ) : tab === 'plans' ? (
            <PlanTab key={plansKey} />
          ) : (
            <ProgressScreen
              key={progressKey}
              first={progressFirst}
              onSetGoal={() => {
                open('settings');
                setSettings('goal');
              }}
            />
          )}
        </main>
        {/* Not in a workout nor on its summary: only their own buttons there. */}
        {!inWorkout && !whole && (
          <nav className="tabbar" aria-label={T.nav.tabs}>
            {tabButton('plans', <ListIcon />)}
            {tabButton('progress', <ChartIcon />, dueMark)}
            <button
              className="start-round"
              aria-label={active ? T.nav.backToWorkout : T.nav.chooseWorkout}
              onClick={() =>
                shell.leave(() => {
                  if (active) return open('workout');
                  // Confirmed: what was not saved is gone, also behind the window.
                  if (unsaved) setPlansKey((k) => k + 1);
                  setStarting(true);
                })
              }
            >
              <PlayIcon />
            </button>
            {tabButton('today', <HomeIcon />)}
            {tabButton('settings', <SlidersIcon />, updateMark && T.nav.newVersion)}
          </nav>
        )}
        {starting && home && (
          <StartSheet home={home} onStarted={() => open('workout')} onOpenPlans={() => open('plans')} onClose={() => setStarting(false)} />
        )}
        {/* Never during a workout, nor with something not saved, nor before it is known if one is waiting. */}
        {home && !inWorkout && !unsaved && updateReady && !updateLater && !onUpdatesPage && <UpdateWindow onLater={() => setUpdateLater(true)} />}
        {shellUi}
      </TitleContext>
    </ShellProvider>
  );
}

/** Only says that „Wyzeruj dane” is done. */
function WipedWindow({ onClose }: { onClose: () => void }) {
  return <TickWindow title={T.nav.dataDeleted} onClose={onClose} />;
}

/* The icon shows the theme a tap switches to. */
function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20.5 13.2A8.6 8.6 0 1 1 10.8 3.5a6.8 6.8 0 0 0 9.7 9.7z" />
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

function SlidersIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7h9M19 7h1M4 17h1M11 17h9" />
      <circle cx="16" cy="7" r="2.6" />
      <circle cx="8" cy="17" r="2.6" />
    </svg>
  );
}

function HomeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 11l8-7 8 7v8.5a.5.5 0 0 1-.5.5H15v-6H9v6H4.5a.5.5 0 0 1-.5-.5z" />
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
      <path d="M6 20v-6M12 20V5M18 20V10" />
    </svg>
  );
}
