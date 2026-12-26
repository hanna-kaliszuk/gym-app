import { useState } from 'react';
import { saveTheme, type Theme } from '../../core';
import { ImportPlan } from './ImportPlan';
import { BackupCard } from './settings/BackupCard';
import { UpdatesCard } from './settings/UpdatesCard';
import { ActivitiesEditor, TrainingDays } from './settings/ActivitiesEditor';

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

export function applyTheme(theme: Theme) {
  if (theme === 'dark') document.documentElement.dataset.theme = 'dark';
  else delete document.documentElement.dataset.theme;
  // The browser's bar takes the page background of the theme just set.
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
  try {
    localStorage.setItem('theme', theme);
  } catch {
    /* private mode */
  }
  // Also kept in the database so it is part of backups.
  void saveTheme(theme);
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
      <BackupCard />
      <UpdatesCard />
    </>
  );
}
