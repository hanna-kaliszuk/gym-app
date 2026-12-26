import { useState } from 'react';
import { db } from '../db/db';
import { ImportPlan } from './ImportPlan';
import { ActivitiesEditor, TrainingDays } from './settings/ActivitiesEditor';

export type Theme = 'light' | 'dark';

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

export function applyTheme(theme: Theme) {
  if (theme === 'dark') document.documentElement.dataset.theme = 'dark';
  else delete document.documentElement.dataset.theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#1B3332' : '#F7F4F1');
  try {
    localStorage.setItem('theme', theme);
  } catch {
    /* private mode */
  }
  // Also kept in the database so it is part of backups.
  void db.settings.put({ key: 'theme', value: theme });
}

export function SettingsScreen() {
  const [theme, setTheme] = useState<Theme>(currentTheme);

  return (
    <>
      <div className="card">
        <h2>Wygląd</h2>
        <label className="toggle">
          <span>Ciemny motyw</span>
          <input
            type="checkbox"
            checked={theme === 'dark'}
            onChange={(e) => {
              const t: Theme = e.target.checked ? 'dark' : 'light';
              applyTheme(t);
              setTheme(t);
            }}
          />
        </label>
      </div>
      <TrainingDays />
      <ActivitiesEditor />
      <div className="card">
        <h2>Plan z pliku</h2>
        <p className="muted small">
          Ponowny import aktualizuje ćwiczenia i plany o tych samych nazwach. Nic nie jest usuwane.
        </p>
        <ImportPlan />
      </div>
      <div className="card">
        <h2>Kopia zapasowa</h2>
        <p className="muted small">Eksport i import pojawią się w etapie 5.</p>
      </div>
    </>
  );
}
