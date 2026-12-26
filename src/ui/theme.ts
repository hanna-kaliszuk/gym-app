import { useSyncExternalStore } from 'react';
import { saveTheme, type Theme } from '../core';

const listeners = new Set<() => void>();

const currentTheme = (): Theme => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

/** The theme on screen; follows every change, also one that comes from a restored backup. */
export function useTheme(): Theme {
  return useSyncExternalStore((onChange) => {
    listeners.add(onChange);
    return () => listeners.delete(onChange);
  }, currentTheme);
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
  listeners.forEach((notify) => notify());
}
