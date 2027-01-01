import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../src/core/texts/en';
import { pl } from '../src/core/texts/pl';

/** A browser with these values kept; `broken` = one that keeps nothing. */
function browser(kept: Record<string, string> = {}, broken = false) {
  vi.resetModules();
  const fail = () => {
    throw new Error('no storage');
  };
  vi.stubGlobal('localStorage', {
    getItem: broken ? fail : (key: string) => kept[key] ?? null,
    setItem: broken ? fail : (key: string, value: string) => void (kept[key] = value),
  });
  return kept;
}
afterEach(() => vi.unstubAllGlobals());

/** Every text with its place; a function is called with the names of its values. */
const texts = (x: unknown, at = ''): [string, string][] =>
  typeof x === 'string'
    ? [[at, x]]
    : typeof x === 'function'
      ? [[at, String(x(...Array.from({ length: x.length }, (_, i) => `<${i}>`)))]]
      : Object.entries(x as object).flatMap(([key, value]) => texts(value, `${at}.${key}`));

describe('texts in English', () => {
  /** Words of a plan file: its format, the same in every language. */
  const FORMAT = ['.planFile.unknownType'];

  it('are all there, with the same values inside, and none is left in Polish', () => {
    const [polish, english] = [new Map(texts(pl)), new Map(texts(en))];
    expect([...english.keys()]).toEqual([...polish.keys()]);
    const values = (text: string) => (text.match(/<\d>/g) ?? []).sort();
    for (const [at, text] of english) {
      expect(text, at).not.toBe('');
      expect(values(text), at).toEqual(values(polish.get(at)!));
      if (!FORMAT.includes(at)) expect(text, at).not.toMatch(/[ąćęłńóśźż„]/i);
    }
  });
});

describe('the chosen language', () => {
  it('is Polish until another one is chosen', async () => {
    browser();
    const core = await import('../src/core');
    expect([core.LANGUAGE, core.WEEKDAY_NAMES[0], core.formatNumber(42.5)]).toEqual(['pl', 'poniedziałek', '42,5']);
  });

  it('in English changes the days, the numbers and the messages', async () => {
    const kept = browser();
    expect((await import('../src/core')).saveLanguage('en')).toBe(true);
    browser(kept);
    const core = await import('../src/core');
    expect([core.LANGUAGE, core.WEEKDAY_NAMES[0], core.formatNumber(42.5)]).toEqual(['en', 'Monday', '42.5']);
    expect(core.parseNumber('42.5')).toBe(42.5);
  });

  it('names the built-in measurements anew, and leaves the own ones', async () => {
    browser({ language: 'en' });
    const { named } = await import('../src/core/domain/metricName');
    const metric = { id: 'waist', name: 'Talia', unit: 'cm' as const, builtin: true, archived: false, order: 1 };
    expect(named(metric).name).toBe('Waist');
    expect(named({ ...metric, id: 'own', name: 'Szyja', builtin: false }).name).toBe('Szyja');
  });

  it('that is not known counts as not chosen', async () => {
    browser({ language: 'xx' });
    expect((await import('../src/core')).LANGUAGE).toBe('pl');
  });

  it('cannot be saved in a browser that keeps nothing', async () => {
    browser({}, true);
    const core = await import('../src/core');
    expect([core.LANGUAGE, core.saveLanguage('en')]).toEqual(['pl', false]);
  });
});

describe('the question about the language', () => {
  it('comes only on the first launch: an app already in use stays in Polish', async () => {
    const kept = browser();
    const { asksForLanguage } = await import('../src/core/api/language');
    const { GymDB } = await import('../src/core/db/db');
    const db = new GymDB('language-test');
    expect(await asksForLanguage(db)).toBe(true);
    expect(kept.language).toBeUndefined();
    await db.activities.add({ id: 'a', name: 'Tenis', weekdays: [1], archived: false } as never);
    expect(await asksForLanguage(db)).toBe(false);
    expect(kept.language).toBe('pl');
  });

  it('does not come back after a choice', async () => {
    browser({ language: 'en' });
    const { asksForLanguage } = await import('../src/core/api/language');
    expect(await asksForLanguage()).toBe(false);
  });
});
