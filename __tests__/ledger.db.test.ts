/**
 * Screens 2–4 queries against a real migrated SQLite database.
 */
import { drizzle } from 'drizzle-orm/expo-sqlite';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';

import type { AppDb } from '@/db/client';
import migrations from '@/db/migrations/migrations';
import {
  activeBorrowings,
  addExtraSource,
  categoryUsage,
  deleteTx,
  findSmsMatch,
  linkExtraToSms,
  listAccounts,
  listCategories,
  loadRows,
  needsReviewCount,
  restoreTx,
  saveAdd,
  saveMerchantRule,
  updateTx,
} from '@/db/queries/ledger';
import { getSettings, setSetting } from '@/db/queries/settings';
import * as schema from '@/db/schema';
import { seedIfNeeded } from '@/db/seed';
import { planAdd, type AddDraft } from '@/domain/addEntry';
import { istStartOfDay, monthRange } from '@/domain/dates';
import { monthSummary } from '@/domain/home';

import { createTestSqlite } from './helpers/nodeExpoSqlite';

const IST = (y: number, m: number, d: number, h = 0) => istStartOfDay(y, m, d) + h * 3_600_000;
const NOW = IST(2026, 12, 10, 10);

async function freshDb() {
  const { client } = createTestSqlite();
  const db = drizzle(client as never, { schema }) as unknown as AppDb;
  await migrate(db, migrations);
  seedIfNeeded(db, 1);
  db.insert(schema.accounts)
    .values([
      { type: 'bank', nickname: 'Salary Bank', last4: '4821', createdAt: 1 },
      {
        type: 'card',
        nickname: 'Coral Card',
        last4: '9012',
        creditLimit: 5_000_000,
        statementDay: 15,
        createdAt: 1,
      },
    ])
    .run();
  return db;
}

function ids(db: AppDb) {
  const acc = listAccounts(db);
  const cats = listCategories(db);
  const byName = (n: string) => cats.find((c) => c.name === n)!.id;
  return {
    cash: acc.find((a) => a.type === 'cash')!.id,
    bank: acc.find((a) => a.type === 'bank')!.id,
    card: acc.find((a) => a.type === 'card')!.id,
    food: byName('Food and dining'),
    groceries: byName('Groceries'),
    freelance: byName('Freelance'),
    accounts: acc,
  };
}

function draft(p: Partial<AddDraft>): AddDraft {
  return {
    tab: 'exp',
    amount: '100',
    occurredAt: NOW,
    note: '',
    categoryId: null,
    accountId: null,
    sourceId: null,
    xferType: 'bill',
    fromId: null,
    toId: null,
    lender: '',
    plan: 'this_month',
    dueDay: null,
    matchSms: true,
    ...p,
  };
}

function add(db: AppDb, p: Partial<AddDraft>) {
  const r = planAdd(draft(p), ids(db).accounts, NOW);
  if (!r.ok) throw new Error(r.error);
  return saveAdd(db, r.plan, NOW);
}

describe('ledger queries (real DB)', () => {
  it('Add entry rows show up in the month with joins, and totals follow the rules', async () => {
    const db = await freshDb();
    const i = ids(db);
    add(db, { tab: 'exp', amount: '349.50', categoryId: i.food, accountId: i.cash, note: 'Tea' });
    add(db, { tab: 'inc', amount: '2000', sourceId: i.freelance, accountId: i.cash });
    add(db, { tab: 'xfer', amount: '10000', fromId: i.bank, toId: i.card, xferType: 'bill' });
    add(db, { tab: 'bor', amount: '5000', lender: 'Karthik S' });

    const rows = loadRows(db, monthRange('2026-12'));
    expect(rows).toHaveLength(3); // borrowed money is not a transaction
    const exp = rows.find((r) => r.kind === 'expense')!;
    expect(exp.amount).toBe(34_950);
    expect(exp.category?.name).toBe('Food and dining');
    expect(exp.account?.nickname).toBe('Cash in hand');
    expect(exp.source).toBe('manual');
    const bill = rows.find((r) => r.kind === 'transfer')!;
    expect(bill.subtype).toBe('card_bill');
    expect(bill.toAccount?.last4).toBe('9012');

    expect(monthSummary(rows)).toEqual({
      income: 200_000,
      spent: 34_950,
      extra: 200_000,
      net: 165_050,
    });
    expect(loadRows(db, monthRange('2026-11'))).toHaveLength(0);

    const bor = activeBorrowings(db);
    expect(bor).toEqual([
      expect.objectContaining({ person: 'Karthik S', amount: 500_000, paid: 0 }),
    ]);
    expect(categoryUsage(db).get(i.food)).toBe(1);
  });

  it('borrowed paid back so far is subtracted', async () => {
    const db = await freshDb();
    add(db, { tab: 'bor', amount: '5000', lender: 'Ravi' });
    const id = activeBorrowings(db)[0]!.id;
    db.insert(schema.borrowPayments)
      .values({ borrowingId: id, amount: 200_000, paidOn: NOW, method: 'cash' })
      .run();
    expect(activeBorrowings(db)[0]!.paid).toBe(200_000);
  });

  it('3B edit: classification, category, rule; delete and restore', async () => {
    const db = await freshDb();
    const i = ids(db);
    db.insert(schema.transactions)
      .values({
        kind: 'expense',
        amount: 50_000,
        occurredAt: NOW,
        accountId: i.bank,
        source: 'sms',
        merchant: 'BigBasket order',
        needsReview: true,
        createdAt: NOW,
        updatedAt: NOW,
      })
      .run();
    expect(needsReviewCount(db)).toBe(1);
    let row = loadRows(db, monthRange('2026-12'))[0]!;

    updateTx(
      db,
      row,
      {
        merchant: 'BigBasket',
        categoryId: i.groceries,
        mode: 'UPI',
        upiApp: 'GPay',
        note: 'Weekly',
        classification: 'normal',
      },
      NOW + 1,
    );
    saveMerchantRule(db, 'BigBasket', i.groceries, NOW);
    saveMerchantRule(db, 'bigbasket', i.food, NOW); // replaces, never duplicates
    row = loadRows(db, monthRange('2026-12'))[0]!;
    expect(row).toMatchObject({
      kind: 'expense',
      merchant: 'BigBasket',
      upiApp: 'GPay',
      note: 'Weekly',
      needsReview: false,
    });
    expect(row.category?.id).toBe(i.groceries);
    expect(needsReviewCount(db)).toBe(0);
    const rules = db.select().from(schema.merchantRules).all();
    expect(rules).toEqual([expect.objectContaining({ keyword: 'bigbasket', categoryId: i.food })]);

    updateTx(
      db,
      row,
      {
        merchant: null,
        categoryId: i.food,
        mode: null,
        upiApp: null,
        note: null,
        classification: 'self',
      },
      NOW + 2,
    );
    row = loadRows(db, monthRange('2026-12'))[0]!;
    expect(row).toMatchObject({ kind: 'transfer', subtype: 'self_transfer', category: null });
    expect(monthSummary([row]).spent).toBe(0);

    updateTx(
      db,
      row,
      {
        merchant: null,
        categoryId: i.food,
        mode: null,
        upiApp: null,
        note: null,
        classification: 'normal',
      },
      NOW + 3,
    );
    row = loadRows(db, monthRange('2026-12'))[0]!;
    expect(row).toMatchObject({ kind: 'expense', subtype: null });

    deleteTx(db, row.id, NOW + 4);
    expect(loadRows(db, monthRange('2026-12'))).toHaveLength(0);
    restoreTx(db, row.id, NOW + 5);
    expect(loadRows(db, monthRange('2026-12'))).toHaveLength(1);
  });

  it('extra money can link to the matching bank credit SMS instead of counting twice', async () => {
    const db = await freshDb();
    const i = ids(db);
    db.insert(schema.transactions)
      .values({
        kind: 'income',
        amount: 200_000,
        occurredAt: NOW - 3_600_000,
        accountId: i.bank,
        source: 'sms',
        createdAt: NOW,
        updatedAt: NOW,
      })
      .run();
    expect(findSmsMatch(db, i.bank, 200_000, NOW)).not.toBeNull();
    expect(findSmsMatch(db, i.bank, 200_100, NOW)).toBeNull();
    expect(findSmsMatch(db, i.bank, 200_000, NOW + 2 * 86_400_000)).toBeNull();
    const m = findSmsMatch(db, i.bank, 200_000, NOW)!;
    linkExtraToSms(db, m.id, i.freelance, 'Logo design', NOW);
    const rows = loadRows(db, monthRange('2026-12'));
    expect(rows).toHaveLength(1);
    expect(monthSummary(rows)).toMatchObject({ income: 200_000, extra: 200_000 });
  });

  it('personal extra sources are added once', async () => {
    const db = await freshDb();
    const id = addExtraSource(db, '  Appa ');
    expect(id).not.toBeNull();
    expect(addExtraSource(db, 'appa')).toBeNull();
    expect(addExtraSource(db, '   ')).toBeNull();
    expect(listCategories(db).find((c) => c.id === id)).toMatchObject({
      kind: 'extra',
      name: 'Appa',
    });
  });

  it('lock counters are stored in settings', async () => {
    const db = await freshDb();
    setSetting(db, 'lock_fails', 3);
    setSetting(db, 'lock_level', 1);
    setSetting(db, 'lock_until', 12345);
    expect(getSettings(db)).toMatchObject({ lock_fails: 3, lock_level: 1, lock_until: 12345 });
    setSetting(db, 'lock_until', null);
    expect(getSettings(db).lock_until).toBeNull();
  });
});
