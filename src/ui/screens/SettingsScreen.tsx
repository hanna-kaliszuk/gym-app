import { useLayoutEffect, type ReactNode } from 'react';
import { APP_VERSION, useActivities, useLastExport, usePlans, useTrainingHome, useUpdateReady } from '../../core';
import { BackLink, ListRow, WarningIcon, WEEKDAY_SHORT } from '../components';
import { ImportPlan } from './ImportPlan';
import { ActivitiesEditor } from './settings/ActivitiesEditor';
import { BackupCard } from './settings/BackupCard';
import { TrainingDays } from './settings/TrainingDays';
import { UpdatesCard } from './settings/UpdatesCard';

export type SettingsPage = 'list' | 'days' | 'activities' | 'import' | 'backup' | 'updates';

const PAGES: Record<Exclude<SettingsPage, 'list'>, { title: string; content: () => ReactNode }> = {
  days: { title: 'Dni treningowe', content: () => <TrainingDays /> },
  activities: { title: 'Aktywności', content: () => <ActivitiesEditor /> },
  import: { title: 'Plan z pliku', content: () => <PlanFromFile /> },
  backup: { title: 'Kopia zapasowa', content: () => <BackupCard /> },
  updates: { title: 'Aktualizacje', content: () => <UpdatesCard /> },
};

/** A short list with the current state of everything; each row opens its own page. */
export function SettingsScreen({ page, onPage }: { page: SettingsPage; onPage: (page: SettingsPage) => void }) {
  useLayoutEffect(() => window.scrollTo(0, 0), [page]);
  if (page === 'list') return <SettingsList onPage={onPage} />;
  const { title, content } = PAGES[page];
  return (
    <>
      <BackLink onClick={() => onPage('list')} label="Ustawienia" />
      <h2 className="section-title">{title}</h2>
      {content()}
    </>
  );
}

const DATE = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });

function SettingsList({ onPage }: { onPage: (page: SettingsPage) => void }) {
  const plans = usePlans();
  const activities = useActivities();
  const lastExport = useLastExport();
  const home = useTrainingHome();
  const updateReady = useUpdateReady();
  if (!plans || !activities || lastExport === undefined || !home) return null;

  const days = plans
    .filter((p) => p.weekday !== null)
    .sort((a, b) => a.weekday! - b.weekday! || a.name.localeCompare(b.name))
    .map((p) => `${p.name} ${WEEKDAY_SHORT[p.weekday!]}`);

  return (
    <>
      <Group title="Trening">
        <Row title="Dni treningowe" onClick={() => onPage('days')}>
          {days.length > 0 ? days.join(' · ') : plans.length > 0 ? 'żaden plan nie ma dnia' : 'nie masz jeszcze planu'}
        </Row>
        <Row title="Aktywności" onClick={() => onPage('activities')}>
          {activities.length > 0 ? activities.map((a) => a.name).join(', ') : 'brak'}
        </Row>
        <Row title="Importuj plan z pliku" onClick={() => onPage('import')}>
          plik .md
        </Row>
      </Group>
      <Group title="Dane">
        <Row title="Kopia zapasowa" onClick={() => onPage('backup')} warning={lastExport === null || home.backupReminder !== null}>
          {lastExport === null ? 'nie masz jeszcze kopii' : `ostatnia: ${DATE.format(lastExport)}`}
        </Row>
      </Group>
      <Group title="Aplikacja">
        <Row title="Aktualizacje" onClick={() => onPage('updates')}>
          {updateReady ? 'dostępna nowa wersja' : `wersja ${APP_VERSION.version}`}
        </Row>
      </Group>
    </>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="group-title">{title}</h2>
      <div className="card rows">
        <ul className="list">{children}</ul>
      </div>
    </section>
  );
}

/** What it is, and its state now. `warning` = needs attention: an icon and stronger text. */
function Row({ title, onClick, warning = false, children }: { title: string; onClick: () => void; warning?: boolean; children: ReactNode }) {
  return (
    <ListRow onClick={onClick}>
      <strong>{title}</strong>
      <span className={`row-state small ${warning ? 'warning' : 'muted'}`}>
        {warning && <WarningIcon />}
        <span>{children}</span>
      </span>
    </ListRow>
  );
}

function PlanFromFile() {
  return (
    <div className="card">
      <p className="muted small">
        Import zastąpi listę ćwiczeń w planach o tych samych nazwach. Ćwiczenia w bibliotece i historia zostaną. Przed importem
        zobaczysz podgląd zmian.
      </p>
      <ImportPlan secondary />
    </div>
  );
}
