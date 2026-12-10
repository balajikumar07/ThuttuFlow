import { drizzle } from 'drizzle-orm/expo-sqlite';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';

import type { AppDb } from '@/db/client';
import migrations from '@/db/migrations/migrations';
import { getSettings, setSetting } from '@/db/queries/settings';
import * as schema from '@/db/schema';
import { seedIfNeeded } from '@/db/seed';
import {
  EXPENSE_CATEGORIES,
  EXTRA_SOURCES,
  SEED_CATEGORIES,
  SYSTEM_CATEGORIES,
} from '@/db/seedData';
import { DEFAULT_SETTINGS } from '@/db/settingsKeys';

import { createTestSqlite } from './helpers/nodeExpoSqlite';

async function freshDb() {
  const { native, client } = createTestSqlite();
  const db = drizzle(client as never, { schema }) as unknown as AppDb;
  await migrate(db, migrations);
  return { db, native };
}

const count = (native: { prepare: (s: string) => { get: () => unknown } }, sql: string) =>
  (native.prepare(sql).get() as { n: number }).n;

describe('seedIfNeeded (real Drizzle migrate + seed)', () => {
  it('seeds 11 expense, 6 extra, 5 system categories and one Cash account', async () => {
    const { db, native } = await freshDb();
    seedIfNeeded(db, 1_700_000_000_000);
    expect(count(native, `SELECT count(*) n FROM categories WHERE kind='expense'`)).toBe(11);
    expect(count(native, `SELECT count(*) n FROM categories WHERE kind='extra'`)).toBe(6);
    expect(count(native, `SELECT count(*) n FROM categories WHERE kind='system'`)).toBe(5);
    const cash = native
      .prepare(`SELECT nickname, last4, sms_tracking FROM accounts WHERE type='cash'`)
      .all();
    expect(cash).toEqual([{ nickname: 'Cash in hand', last4: null, sms_tracking: 0 }]);
  });

  it('is idempotent: running it again adds nothing', async () => {
    const { db, native } = await freshDb();
    seedIfNeeded(db);
    seedIfNeeded(db);
    seedIfNeeded(db);
    expect(count(native, 'SELECT count(*) n FROM categories')).toBe(22);
    expect(count(native, 'SELECT count(*) n FROM accounts')).toBe(1);
    expect(count(native, 'SELECT count(*) n FROM settings')).toBe(
      Object.keys(DEFAULT_SETTINGS).length,
    );
  });

  it('never overwrites a setting the user already changed', async () => {
    const { db } = await freshDb();
    seedIfNeeded(db);
    setSetting(db, 'theme', 'heritage');
    setSetting(db, 'mode', 'dark');
    seedIfNeeded(db);
    const s = getSettings(db);
    expect(s.theme).toBe('heritage');
    expect(s.mode).toBe('dark');
  });

  it('starts with the owner defaults', async () => {
    const { db } = await freshDb();
    seedIfNeeded(db);
    expect(getSettings(db)).toEqual(DEFAULT_SETTINGS);
    expect(getSettings(db)).toMatchObject({
      theme: 'ocean',
      mode: 'system',
      auto_lock: 'immediate',
      block_screenshots: true,
      onboarded: false,
      activation_ts: null,
    });
  });

  it('round-trips timestamps and booleans', async () => {
    const { db } = await freshDb();
    seedIfNeeded(db);
    setSetting(db, 'activation_ts', 1_796_000_000_000);
    setSetting(db, 'sms_enabled', true);
    expect(getSettings(db)).toMatchObject({ activation_ts: 1_796_000_000_000, sms_enabled: true });
    setSetting(db, 'activation_ts', null);
    expect(getSettings(db).activation_ts).toBeNull();
  });

  it('system categories carry stable codes for later rules', async () => {
    const { db, native } = await freshDb();
    seedIfNeeded(db);
    const codes = native
      .prepare(`SELECT system_code c FROM categories WHERE system_code IS NOT NULL ORDER BY c`)
      .all()
      .map((r) => (r as { c: string }).c);
    expect(codes).toEqual([
      'card_bill',
      'debt_repayment',
      'refund',
      'salary',
      'transfer',
      'uncategorized',
    ]);
  });

  it('seed list matches DECISIONS.md (names, no personal sources)', () => {
    expect(EXPENSE_CATEGORIES.map((c) => c.name)).toEqual([
      'Food and dining',
      'Groceries',
      'Fuel and commute',
      'Travel',
      'Bills and utilities',
      'Rent',
      'Shopping',
      'Health and gym',
      'Entertainment',
      'Personal',
      'Other',
    ]);
    expect(EXTRA_SOURCES.map((c) => c.name)).toEqual([
      'Freelance',
      'Bonus',
      'Gift',
      'Refund / cashback',
      'Interest',
      'Other',
    ]);
    expect(SYSTEM_CATEGORIES.map((c) => c.name)).toEqual([
      'Salary',
      'Transfer',
      'Card bill',
      'Debt repayment',
      'Uncategorized',
    ]);
    const names = SEED_CATEGORIES.map((c) => c.name.toLowerCase());
    for (const personal of ['appa', 'amma']) expect(names).not.toContain(personal);
    for (const c of SEED_CATEGORIES) {
      expect(c.colorSlot).toBeGreaterThanOrEqual(0);
      expect(c.colorSlot).toBeLessThanOrEqual(6);
    }
  });
});
