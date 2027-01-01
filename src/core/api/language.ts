import { db, type GymDB } from '../db/db';
import { saveLanguage, savedLanguage } from '../language';

export { LANGUAGE, saveLanguage, type Language } from '../language';

/**
 * Whether to ask for the language: only on the first launch. An app that was in use before there was
 * a choice stays in Polish and does not ask.
 */
export async function asksForLanguage(from: GymDB = db): Promise<boolean> {
  if (savedLanguage()) return false;
  const used = [from.exercises, from.plans, from.sessions, from.activities, from.measurements, from.photos];
  const rows = await Promise.all(used.map((table) => table.count()));
  if (rows.every((n) => n === 0)) return true;
  saveLanguage('pl');
  return false;
}
