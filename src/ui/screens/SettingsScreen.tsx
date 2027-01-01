import { useLayoutEffect, useState, type ReactNode } from 'react';
import { APP_VERSION, useLastExport, useQueueState, useTrainingHome, useUpdateReady } from '../../core';
import { BackLink, ExclamationIcon, WarningIcon } from '../components';
import { ActivitiesEditor } from './settings/ActivitiesEditor';
import { ArchivePage } from './settings/ArchivePage';
import { BackupCard } from './settings/BackupCard';
import { ChartPage } from './settings/ChartPage';
import { ExercisesPage } from './settings/ExercisesPage';
import { GoalArchivePage } from './settings/GoalArchivePage';
import { GoalPage } from './settings/GoalPage';
import { RemindersPage } from './settings/RemindersPage';
import { LONG_DATE, planTitle } from '../format';
import { useShell } from '../shell';
import { ResetData } from './settings/ResetData';
import { ResetQueue } from './settings/ResetQueue';
import { UpdatesCard } from './settings/UpdatesCard';

export type SettingsPage = 'list' | 'exercises' | 'activities' | 'chart' | 'goal' | 'reminders' | 'goalArchive' | 'archive' | 'backup' | 'updates' | 'reset';

/** Title at the top of the screen, unless the page sets its own (see useTitle). */
export const settingsTitle = (page: SettingsPage): string => (page === 'list' ? 'Ustawienia' : PAGES[page].title);

/** Where a page can lead. */
type Go = { back: () => void; backup: () => void; afterReset: () => void };

const PAGES: Record<Exclude<SettingsPage, 'list'>, { title: string; content: (go: Go) => ReactNode }> = {
  exercises: { title: 'Ćwiczenia', content: ({ back }) => <ExercisesPage onBack={back} /> },
  activities: { title: 'Aktywności', content: () => <ActivitiesEditor /> },
  chart: { title: 'Wykresy', content: () => <ChartPage /> },
  goal: { title: 'Cel', content: () => <GoalPage /> },
  reminders: { title: 'Przypomnienia', content: () => <RemindersPage /> },
  goalArchive: { title: 'Archiwum celów', content: ({ back }) => <GoalArchivePage onBack={back} /> },
  archive: { title: 'Archiwum', content: ({ back }) => <ArchivePage onBack={back} /> },
  backup: { title: 'Kopia zapasowa', content: () => <BackupCard /> },
  updates: { title: 'Aktualizacje', content: () => <UpdatesCard /> },
  reset: { title: 'Wyzeruj dane', content: ({ backup, afterReset }) => <ResetData onDone={afterReset} onBackup={backup} /> },
};

/** With their own way back: one thing from the list opens inside them. */
const OWN_WAY_BACK = new Set<SettingsPage>(['exercises', 'archive', 'goalArchive']);

/** A short list; each row opens its own page. The backup and the version also say how they are now. */
export function SettingsScreen({
  page,
  onPage,
  onReset,
}: {
  page: SettingsPage;
  onPage: (page: SettingsPage) => void;
  /** All data has been deleted. */
  onReset: () => void;
}) {
  useLayoutEffect(() => window.scrollTo(0, 0), [page]);
  if (page === 'list') return <SettingsList onPage={onPage} />;
  return (
    <div className="settings">
      {!OWN_WAY_BACK.has(page) && <BackLink onClick={() => onPage('list')} label="Ustawienia" />}
      {PAGES[page].content({ back: () => onPage('list'), backup: () => onPage('backup'), afterReset: onReset })}
    </div>
  );
}

function SettingsList({ onPage }: { onPage: (page: SettingsPage) => void }) {
  const lastExport = useLastExport();
  const home = useTrainingHome();
  const updateReady = useUpdateReady();
  const queue = useQueueState();
  const [resetting, setResetting] = useState(false);
  const { say } = useShell();
  if (lastExport === undefined || !home || !queue) return null;

  return (
    <div className="settings">
      <Group title="Trening">
        <Row title={PAGES.exercises.title} onClick={() => onPage('exercises')} />
        <Row title={PAGES.activities.title} onClick={() => onPage('activities')} />
        <Row title={PAGES.chart.title} onClick={() => onPage('chart')} />
        <Row title={PAGES.archive.title} onClick={() => onPage('archive')} />
        <Row title="Wyzeruj kolejkę" onClick={() => setResetting(true)}>
          {queue.next ? <span className="one-line">{`następny: ${planTitle(queue.next.planName)}`}</span> : 'żaden plan nie ma dnia'}
        </Row>
      </Group>
      <Group title="Progres">
        <Row title={PAGES.goal.title} onClick={() => onPage('goal')} />
        <Row title={PAGES.reminders.title} onClick={() => onPage('reminders')} />
        <Row title={PAGES.goalArchive.title} onClick={() => onPage('goalArchive')} />
      </Group>
      <Group title="Aplikacja">
        <Row title="Kopia zapasowa" onClick={() => onPage('backup')} mark={lastExport === null || home.backupReminder ? 'warning' : undefined}>
          {lastExport === null ? 'nie masz jeszcze kopii' : `ostatnia: ${LONG_DATE.format(lastExport)}`}
        </Row>
        <Row title="Aktualizacje" onClick={() => onPage('updates')} mark={updateReady ? 'update' : undefined}>
          {updateReady ? 'dostępna nowa wersja' : `wersja ${APP_VERSION.version}`}
        </Row>
        <Row title={PAGES.reset.title} onClick={() => onPage('reset')}>
          usuwa wszystko z{'\u00a0'}aplikacji
        </Row>
      </Group>
      {resetting && (
        <ResetQueue
          state={queue}
          onDone={() => {
            setResetting(false);
            say('Kolejka wyzerowana');
          }}
          onClose={() => setResetting(false)}
        />
      )}
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="list-title">{title}</h2>
      <ul className="list surface-list link-list">{children}</ul>
    </section>
  );
}

/**
 * What it is, and its state now, if any. Only a row that needs something has a `mark`: "warning" or
 * "update" (the same "!" as at Ustawienia in the bottom bar); the words say it too.
 */
function Row({ title, onClick, mark, children }: { title: string; onClick: () => void; mark?: 'warning' | 'update'; children?: ReactNode }) {
  return (
    <li className="tap-row">
      <button onClick={onClick}>
        <span className="activity-name">
          {title}
          {children && <span className={`small ${mark ? 'warning' : 'muted'}`}>{children}</span>}
        </span>
        {mark === 'warning' && <WarningIcon />}
        {mark === 'update' && (
          <span className="update-mark" aria-hidden="true">
            <ExclamationIcon />
          </span>
        )}
        <span className="chevron" aria-hidden="true">
          ›
        </span>
      </button>
    </li>
  );
}
