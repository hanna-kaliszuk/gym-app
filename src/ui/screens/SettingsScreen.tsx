import { useLayoutEffect, useState, type ReactNode } from 'react';
import { APP_VERSION, LANGUAGE, useLastExport, useQueueState, useTrainingHome, useUpdateReady } from '../../core';
import { BackLink, ExclamationIcon, WarningIcon } from '../components';
import { ActivitiesEditor } from './settings/ActivitiesEditor';
import { ArchivePage } from './settings/ArchivePage';
import { BackupCard } from './settings/BackupCard';
import { ChartPage } from './settings/ChartPage';
import { ExercisesPage } from './settings/ExercisesPage';
import { GoalArchivePage } from './settings/GoalArchivePage';
import { GoalPage } from './settings/GoalPage';
import { LanguageWindow } from './settings/LanguageWindow';
import { RemindersPage } from './settings/RemindersPage';
import { LONG_DATE, planTitle } from '../format';
import { useShell } from '../shell';
import { ResetData } from './settings/ResetData';
import { ResetQueue } from './settings/ResetQueue';
import { UpdatesCard } from './settings/UpdatesCard';
import { T } from '../texts';
import { LANGUAGES } from '../texts/languages';

export type SettingsPage = 'list' | 'exercises' | 'activities' | 'chart' | 'goal' | 'reminders' | 'goalArchive' | 'archive' | 'backup' | 'updates' | 'reset';

/** Title at the top of the screen, unless the page sets its own (see useTitle). */
export const settingsTitle = (page: SettingsPage): string => (page === 'list' ? T.settings.title : PAGES[page].title);

/** Where a page can lead. */
type Go = { back: () => void; backup: () => void; afterReset: () => void };

const PAGES: Record<Exclude<SettingsPage, 'list'>, { title: string; content: (go: Go) => ReactNode }> = {
  exercises: { title: T.exercise.title, content: ({ back }) => <ExercisesPage onBack={back} /> },
  activities: { title: T.activity.title, content: () => <ActivitiesEditor /> },
  chart: { title: T.settings.charts, content: () => <ChartPage /> },
  goal: { title: T.goal.title, content: () => <GoalPage /> },
  reminders: { title: T.reminders.title, content: () => <RemindersPage /> },
  goalArchive: { title: T.goal.archive, content: ({ back }) => <GoalArchivePage onBack={back} /> },
  archive: { title: T.settings.archive, content: ({ back }) => <ArchivePage onBack={back} /> },
  backup: { title: T.settings.backup, content: () => <BackupCard /> },
  updates: { title: T.settings.updates, content: () => <UpdatesCard /> },
  reset: { title: T.settings.reset, content: ({ backup, afterReset }) => <ResetData onDone={afterReset} onBackup={backup} /> },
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
      {!OWN_WAY_BACK.has(page) && <BackLink onClick={() => onPage('list')} label={T.settings.title} />}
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
  const [choosingLanguage, setChoosingLanguage] = useState(false);
  const { say } = useShell();
  if (lastExport === undefined || !home || !queue) return null;

  return (
    <div className="settings">
      <Group title={T.settings.training}>
        <Row title={PAGES.exercises.title} onClick={() => onPage('exercises')} />
        <Row title={PAGES.activities.title} onClick={() => onPage('activities')} />
        <Row title={PAGES.chart.title} onClick={() => onPage('chart')} />
        <Row title={PAGES.archive.title} onClick={() => onPage('archive')} />
        <Row title={T.queue.reset} onClick={() => setResetting(true)}>
          {queue.next ? <span className="one-line">{T.queue.next(planTitle(queue.next.planName))}</span> : T.queue.noDays}
        </Row>
      </Group>
      <Group title={T.settings.progress}>
        <Row title={PAGES.goal.title} onClick={() => onPage('goal')} />
        <Row title={PAGES.reminders.title} onClick={() => onPage('reminders')} />
        <Row title={PAGES.goalArchive.title} onClick={() => onPage('goalArchive')} />
      </Group>
      <Group title={T.settings.app}>
        <Row title={T.settings.backup} onClick={() => onPage('backup')} mark={lastExport === null || home.backupReminder ? 'warning' : undefined}>
          {lastExport === null ? T.settings.noBackup : T.settings.lastBackup(LONG_DATE.format(lastExport))}
        </Row>
        <Row title={T.settings.updates} onClick={() => onPage('updates')} mark={updateReady ? 'update' : undefined}>
          {updateReady ? T.settings.newVersion : T.settings.version(APP_VERSION.version)}
        </Row>
        <Row title={T.language.title} onClick={() => setChoosingLanguage(true)}>
          {LANGUAGES[LANGUAGE].name}
        </Row>
        <Row title={PAGES.reset.title} onClick={() => onPage('reset')}>
          {T.settings.resetAbout}
        </Row>
      </Group>
      {choosingLanguage && <LanguageWindow onClose={() => setChoosingLanguage(false)} />}
      {resetting && (
        <ResetQueue
          state={queue}
          onDone={() => {
            setResetting(false);
            say(T.queue.done);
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
