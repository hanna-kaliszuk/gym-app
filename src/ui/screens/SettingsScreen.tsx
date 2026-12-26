import { ImportPlan } from './ImportPlan';
import { BackupCard } from './settings/BackupCard';
import { UpdatesCard } from './settings/UpdatesCard';
import { ActivitiesEditor, TrainingDays } from './settings/ActivitiesEditor';

export function SettingsScreen() {
  return (
    <>
      <TrainingDays />
      <ActivitiesEditor />
      <div className="card">
        <h2>Plan z pliku</h2>
        <p className="muted small">
          Ponowny import aktualizuje ćwiczenia i plany o tych samych nazwach. Nic nie jest usuwane.
        </p>
        <ImportPlan />
      </div>
      <BackupCard />
      <UpdatesCard />
    </>
  );
}
