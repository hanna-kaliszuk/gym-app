import { useLayoutEffect, type ReactNode } from 'react';
import { APP_VERSION, useActivities, useLastExport, usePlanTimes, useTrainingHome, useUpdateReady } from '../../core';
import { BackLink, ExclamationIcon, WarningIcon } from '../components';
import { formatWeekdays } from '../format';
import { ImportPlan } from './ImportPlan';
import { ActivitiesEditor } from './settings/ActivitiesEditor';
import { BackupCard } from './settings/BackupCard';
import { TrainingDays } from './settings/TrainingDays';
import { UpdatesCard } from './settings/UpdatesCard';

export type SettingsPage = 'list' | 'days' | 'activities' | 'import' | 'backup' | 'updates';

/** Title at the top of the screen. */
export const settingsTitle = (page: SettingsPage): string => (page === 'list' ? 'Ustawienia' : PAGES[page].title);

const PAGES: Record<Exclude<SettingsPage, 'list'>, { title: string; content: (onPage: (page: SettingsPage) => void) => ReactNode }> = {
  days: { title: 'Dni treningowe', content: (onPage) => <TrainingDays onImport={() => onPage('import')} /> },
  activities: { title: 'Aktywności', content: () => <ActivitiesEditor /> },
  import: { title: 'Plan z pliku', content: () => <PlanFromFile /> },
  backup: { title: 'Kopia zapasowa', content: () => <BackupCard /> },
  updates: { title: 'Aktualizacje', content: () => <UpdatesCard /> },
};

/** A short list with the current state of everything; each row opens its own page. */
export function SettingsScreen({ page, onPage }: { page: SettingsPage; onPage: (page: SettingsPage) => void }) {
  useLayoutEffect(() => window.scrollTo(0, 0), [page]);
  if (page === 'list') return <SettingsList onPage={onPage} />;
  return (
    <div className="settings">
      <BackLink onClick={() => onPage('list')} label="Ustawienia" />
      {PAGES[page].content(onPage)}
    </div>
  );
}

const DATE = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });

function SettingsList({ onPage }: { onPage: (page: SettingsPage) => void }) {
  const plans = usePlanTimes();
  const activities = useActivities();
  const lastExport = useLastExport();
  const home = useTrainingHome();
  const updateReady = useUpdateReady();
  if (!plans || !activities || lastExport === undefined || !home) return null;

  const days = plans
    .filter(({ plan }) => plan.weekdays.length > 0)
    .map(({ plan }) => `${plan.name} ${formatWeekdays(plan.weekdays)}`);

  return (
    <div className="settings">
      <Group title="Trening">
        <Row title="Dni treningowe" onClick={() => onPage('days')}>
          {days.length > 0 ? days.join(' · ') : plans.length > 0 ? 'żaden plan nie ma dnia' : 'nie masz jeszcze planu'}
        </Row>
        <Row title="Aktywności" onClick={() => onPage('activities')}>
          {activities.length > 0 ? activities.map((a) => a.name).join(', ') : 'brak'}
        </Row>
        <Row title="Plan z pliku" onClick={() => onPage('import')}>
          importuj z pliku .md
        </Row>
      </Group>
      <Group title="Aplikacja">
        <Row title="Kopia zapasowa" onClick={() => onPage('backup')} mark={lastExport === null || home.backupReminder ? 'warning' : undefined}>
          {lastExport === null ? 'nie masz jeszcze kopii' : `ostatnia: ${DATE.format(lastExport)}`}
        </Row>
        <Row title="Aktualizacje" onClick={() => onPage('updates')} mark={updateReady ? 'update' : undefined}>
          {updateReady ? 'dostępna nowa wersja' : `wersja ${APP_VERSION.version}`}
        </Row>
      </Group>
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
 * What it is, and its state now. Only a row that needs something has a `mark`: "warning" or
 * "update" (the same "!" as at Ustawienia in the bottom bar); the words say it too.
 */
function Row({ title, onClick, mark, children }: { title: string; onClick: () => void; mark?: 'warning' | 'update'; children: ReactNode }) {
  return (
    <li className="tap-row">
      <button onClick={onClick}>
        <span className="activity-name">
          {title}
          <span className={`small ${mark ? 'warning' : 'muted'}`}>{children}</span>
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

function PlanFromFile() {
  return (
    <div className="card">
      <ImportPlan
        label="Wybierz plik .md"
        intro="Import zastąpi listę ćwiczeń w planach o tych samych nazwach. Ćwiczenia w bibliotece i historia zostaną. Przed importem zobaczysz podgląd zmian."
      />
    </div>
  );
}
