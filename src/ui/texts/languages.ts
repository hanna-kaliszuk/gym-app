import type { Language } from '../../core';

/** Shown in every language at once: whoever reads them may not know the present one. */
export const LANGUAGES: Record<Language, { name: string; ask: string; later: string }> = {
  pl: { name: 'Polski', ask: 'Wybierz język', later: 'Zmienisz go w\u00a0Ustawieniach.' },
  en: { name: 'English', ask: 'Choose your language', later: 'You can change it in\u00a0Settings.' },
};
