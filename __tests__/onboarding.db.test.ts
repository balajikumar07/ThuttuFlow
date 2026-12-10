import { drizzle } from 'drizzle-orm/expo-sqlite';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';

import type { AppDb } from '@/db/client';
import migrations from '@/db/migrations/migrations';
import { finishOnboarding, saveOnboardingAccounts } from '@/db/queries/onboarding';
import { getSettings, setSetting } from '@/db/queries/settings';
import * as schema from '@/db/schema';
import { seedIfNeeded } from '@/db/seed';
import type { ValidAccount } from '@/domain/accountDraft';

import { createTestSqlite } from './helpers/nodeExpoSqlite';

async function freshDb() {
  const { client } = createTestSqlite();
  const db = drizzle(client as never, { schema }) as unknown as AppDb;
  await migrate(db, migrations);
  seedIfNeeded(db, 1);
  return db;
}

const bank: ValidAccount = {
  type: 'bank',
  nickname: 'Salary Bank',
  last4: '4821',
  creditLimit: null,
  statementDay: null,
};
const card: ValidAccount = {
  type: 'card',
  nickname: 'Coral Card',
  last4: '9012',
  creditLimit: 5_000_000,
  statementDay: 15,
};

describe('onboarding (real DB)', () => {
  it('saves 1C accounts next to Cash in hand', async () => {
    const db = await freshDb();
    saveOnboardingAccounts(db, [bank, card], 100);
    const rows = db.select().from(schema.accounts).all();
    expect(rows.map((r) => [r.type, r.nickname, r.last4])).toEqual([
      ['cash', 'Cash in hand', null],
      ['bank', 'Salary Bank', '4821'],
      ['card', 'Coral Card', '9012'],
    ]);
    const c = rows.find((r) => r.type === 'card');
    expect(c?.creditLimit).toBe(5_000_000);
    expect(c?.statementDay).toBe(15);
  });

  it('going back and continuing again replaces, never duplicates', async () => {
    const db = await freshDb();
    saveOnboardingAccounts(db, [bank, card]);
    saveOnboardingAccounts(db, [card]);
    const rows = db.select().from(schema.accounts).all();
    expect(rows.map((r) => r.type)).toEqual(['cash', 'card']);
  });

  it('zero accounts still leaves Cash in hand', async () => {
    const db = await freshDb();
    saveOnboardingAccounts(db, []);
    expect(
      db
        .select()
        .from(schema.accounts)
        .all()
        .map((r) => r.type),
    ).toEqual(['cash']);
  });

  it('the database itself refuses a full account number', async () => {
    const db = await freshDb();
    expect(() => saveOnboardingAccounts(db, [{ ...bank, last4: '50100012344821' }])).toThrow();
    // the transaction rolled back: nothing half-saved
    expect(
      db
        .select()
        .from(schema.accounts)
        .all()
        .map((r) => r.type),
    ).toEqual(['cash']);
  });

  it('finishing sets activation now, onboarded, and clears drafts', async () => {
    const db = await freshDb();
    setSetting(db, 'onboarding_step', 4);
    setSetting(db, 'onboarding_draft', '[{"type":"bank"}]');
    finishOnboarding(db, { smsEnabled: false }, 1_796_000_000_000);
    const s = getSettings(db);
    expect(s).toMatchObject({
      onboarded: true,
      sms_enabled: false,
      activation_ts: 1_796_000_000_000,
      sms_checkpoint_ts: 1_796_000_000_000,
      onboarding_step: 1,
      onboarding_draft: '',
    });
  });

  it('accounts cannot be replaced after onboarding is finished', async () => {
    const db = await freshDb();
    saveOnboardingAccounts(db, [bank]);
    finishOnboarding(db, { smsEnabled: true }, 5);
    expect(getSettings(db).sms_enabled).toBe(true);
    expect(() => saveOnboardingAccounts(db, [])).toThrow('onboarding already finished');
    expect(db.select().from(schema.accounts).all()).toHaveLength(2);
  });
});
