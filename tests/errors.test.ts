import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { errorText, WrongValues } from '../src/core';
import { BackupError, parseBackup } from '../src/core/backup/backup';
import { GymDB } from '../src/core/db/db';
import { createPlan } from '../src/core/db/plans';
import { UserError } from '../src/core/domain/errors';

const thrownBy = (action: () => Promise<unknown>) => action().then(() => null, (e: unknown) => e);

describe('what is shown when something fails', () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  afterEach(() => log.mockClear());

  it('a message for the user as it is; anything else gives way to the text of the screen and goes to the console', () => {
    expect(errorText(new UserError('Wybierz datę'), 'Nie udało się zapisać')).toBe('Wybierz datę');
    expect(errorText(new WrongValues(['waist']), '-')).toBe('Wpisz liczbę większą od 0');
    expect(errorText(new BackupError('Plik kopii jest uszkodzony.'), '-')).toBe('Plik kopii jest uszkodzony.');
    expect(log).not.toHaveBeenCalled();
    const technical = new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    for (const e of [technical, new TypeError('undefined is not an object'), 'text', undefined]) expect(errorText(e, 'Nie udało się zapisać')).toBe('Nie udało się zapisać');
    expect(log).toHaveBeenCalledTimes(4);
  });

  it('a message from inside a transaction of the database stays a message for the user', async () => {
    const db = new GymDB('errors');
    await db.open();
    const empty = await thrownBy(() => createPlan(db, '', []));
    expect(empty).toBeInstanceOf(UserError);
    db.close();
    const closed = await thrownBy(() => createPlan(db, 'A', []));
    expect(closed).toBeInstanceOf(Error);
    expect(errorText(closed, 'Nie udało się zapisać')).toBe('Nie udało się zapisać');
  });

  it('a file that is not a backup', () => {
    expect(() => parseBackup(new Uint8Array([1, 2, 3]), 1)).toThrow(UserError);
  });
});
