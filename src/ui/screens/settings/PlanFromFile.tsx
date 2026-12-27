import { CheckIcon, FileIcon, StatusCard } from '../../components';
import { usePlanImport } from '../ImportPlan';

/** Ustawienia → Plan z pliku .md. */
export function PlanFromFile() {
  const { choose, done, error, ui } = usePlanImport();
  return (
    <>
      {/* Always here, so that screen readers read out what changes in it. */}
      <div role="status">
        {done ? (
          <StatusCard
            title="Zaimportowano"
            mark={
              <span className="start-tick fresh">
                <CheckIcon />
              </span>
            }
          >
            Plany są w zakładce Plany.
          </StatusCard>
        ) : (
          <StatusCard
            title="Wczytaj plan"
            mark={
              <span className="status-mark">
                <FileIcon />
              </span>
            }
          >
            Najpierw zobaczysz podgląd zmian.
          </StatusCard>
        )}
      </div>
      <button className={done ? 'btn raised page-btn' : 'btn action page-btn'} onClick={choose}>
        {done ? 'Wybierz inny plik' : 'Wybierz plik .md'}
      </button>
      <div role="status">{error && <p className="page-message error">{error}</p>}</div>
      <p className="muted page-note">
        Import zastąpi listę ćwiczeń w planach o tych samych nazwach. Lista ćwiczeń w Ustawieniach i historia zostaną.
      </p>
      {ui}
    </>
  );
}
