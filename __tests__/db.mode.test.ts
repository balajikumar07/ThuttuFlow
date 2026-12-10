import { DB_NAME, DEV_DB_NAME, dbModeFor, dbNameFor } from '@/db/dbMode';

describe('database mode', () => {
  it('uses the plain dev database only inside Expo Go', () => {
    expect(dbModeFor('storeClient')).toBe('dev-plain');
  });

  it('requires encryption everywhere else, including unknown environments', () => {
    expect(dbModeFor('standalone')).toBe('encrypted');
    expect(dbModeFor('bare')).toBe('encrypted');
    expect(dbModeFor(undefined)).toBe('encrypted');
    expect(dbModeFor('')).toBe('encrypted');
  });

  it('keeps the dev database in a separate file from the real one', () => {
    expect(dbNameFor('dev-plain')).toBe(DEV_DB_NAME);
    expect(dbNameFor('encrypted')).toBe(DB_NAME);
    expect(DEV_DB_NAME).not.toBe(DB_NAME);
  });
});
