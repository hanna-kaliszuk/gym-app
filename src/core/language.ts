export type Language = 'pl' | 'en';

/**
 * Kept in this browser, not in the database: the texts are needed before the database opens. So it
 * is not part of a backup, and „Wyzeruj dane” does not change it.
 */
const KEY = 'language';

/** The chosen language; null = not chosen yet. */
export function savedLanguage(): Language | null {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === 'pl' || saved === 'en' ? saved : null;
  } catch {
    return null;
  }
}

/** False when this browser keeps nothing. The texts change when the app is opened again. */
export function saveLanguage(language: Language): boolean {
  try {
    localStorage.setItem(KEY, language);
  } catch {
    return false;
  }
  return savedLanguage() === language;
}

/** The language of the app from its opening to its closing. */
export const LANGUAGE: Language = savedLanguage() ?? 'pl';
