import { useLayoutEffect, type ReactNode } from 'react';
import { APP_VERSION, useLastExport, useTrainingHome, useUpdateReady } from '../../core';
import { BackLink, ExclamationIcon, WarningIcon } from '../components';
import { ActivitiesEditor } from './settings/ActivitiesEditor';
import { ArchivePage } from './settings/ArchivePage';
import { BackupCard } from './settings/BackupCard';
import { ExercisesPage } from './settings/ExercisesPage';
import { PlanFromFile } from './settings/PlanFromFile';
import { ResetData } from './settings/ResetData';
import { UpdatesCard } from './settings/UpdatesCard';

export type SettingsPage = 'list' | 'exercises' | 'activities' | 'import' | 'archive' | 'backup' | 'updates';

/** Title at the top of the screen, unless the page sets its own (see useTitle). */
export const settingsTitle = (page: SettingsPage): string => (page === 'list' ? 'Ustawienia' : PAGES[page].title);

const PAGES: Record<Exclude<SettingsPage, 'list'>, { title: string; content: (back: () => void) => ReactNode }> = {
  /** With its own way back: an exercise opens inside it. */
  exercises: { title: 'Ćwiczenia', content: (back) => <ExercisesPage onBack={back} /> },
  activities: { title: 'Aktywności', content: () => <ActivitiesEditor /> },
  import: { title: 'Plan z pliku .md', content: () => <PlanFromFile /> },
  archive: { title: 'Archiwum', content: () => <ArchivePage /> },
  backup: { title: 'Kopia zapasowa', content: () => <BackupCard /> },
  updates: { title: 'Aktualizacje', content: () => <UpdatesCard /> },
};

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
  if (page === 'list') return <SettingsList onPage={onPage} onReset={onReset} />;
  return (
    <div className="settings">
      {page !== 'exercises' && <BackLink onClick={() => onPage('list')} label="Ustawienia" />}
      {PAGES[page].content(() => onPage('list'))}
    </div>
  );
}

const DATE = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });

function SettingsList({ onPage, onReset }: { onPage: (page: SettingsPage) => void; onReset: () => void }) {
  const lastExport = useLastExport();
  const home = useTrainingHome();
  const updateReady = useUpdateReady();
  if (lastExport === undefined || !home) return null;

  return (
    <div className="settings">
      <Group title="Trening">
        <Row title={PAGES.exercises.title} onClick={() => onPage('exercises')} />
        <Row title={PAGES.activities.title} onClick={() => onPage('activities')} />
        <Row title={PAGES.import.title} onClick={() => onPage('import')} />
        <Row title={PAGES.archive.title} onClick={() => onPage('archive')} />
      </Group>
      <Group title="Aplikacja">
        <Row title="Kopia zapasowa" onClick={() => onPage('backup')} mark={lastExport === null || home.backupReminder ? 'warning' : undefined}>
          {lastExport === null ? 'nie masz jeszcze kopii' : `ostatnia: ${DATE.format(lastExport)}`}
        </Row>
        <Row title="Aktualizacje" onClick={() => onPage('updates')} mark={updateReady ? 'update' : undefined}>
          {updateReady ? 'dostępna nowa wersja' : `wersja ${APP_VERSION.version}`}
        </Row>
      </Group>
      <ResetData onDone={onReset} />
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
