/**
 * Screen 5: borrowed / lent money (rules, real-DB queries, screen and sheets),
 * plus the 3B "Link as borrowed money repayment" row.
 */
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/expo-sqlite';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { BorrowBody } from '@/components/borrowed/BorrowSheet';
import { PayBody } from '@/components/borrowed/PaySheet';
import { ToastProvider } from '@/components/Toast';
import { TxDetailSheet } from '@/components/tx/TxDetailSheet';
import type { AppDb } from '@/db/client';
import migrations from '@/db/migrations/migrations';
import {
  addPayment,
  findBorrowCredit,
  listBorrowings,
  listPayments,
  listRepayDebits,
  personHistory,
  saveBorrowing,
} from '@/db/queries/borrowed';
import { activeBorrowings, listAccounts, loadRows, updateTx } from '@/db/queries/ledger';
import * as schema from '@/db/schema';
import { seedIfNeeded } from '@/db/seed';
import { bankFlowFor } from '@/domain/accounts';
import { borrowDueDate } from '@/domain/addEntry';
import {
  applyPayment,
  borrowSummary,
  dueBucket,
  halfOf,
  initials,
  payAmount,
  personSuggestions,
  rankDebits,
  repaidPct,
  sortActive,
  validateBorrowForm,
  type BorrowForm,
  type BorrowItem,
} from '@/domain/borrowed';
import { istStartOfDay, monthKeyOf, monthRange } from '@/domain/dates';
import { borrowedDue, monthSummary } from '@/domain/home';
import { kindLabel, rowTitle, type LedgerRow } from '@/domain/ledger';
import { buildTheme, ThemeProvider } from '@/theme';

import Borrowed from '../app/(tabs)/borrowed';
import { createTestSqlite } from './helpers/nodeExpoSqlite';

let mockDb: AppDb;
jest.mock('@/db/DbProvider', () => ({
  useDb: () => ({ db: mockDb, sqlite: {}, mode: 'dev-plain' }),
  useDbRestart: () => jest.fn(),
}));
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), replace: jest.fn() },
}));

const H = 3_600_000;
const DAY = 24 * H;
const IST = (y: number, m: number, d: number, h = 0) => istStartOfDay(y, m, d) + h * H;
const NOW = IST(2026, 12, 10, 12);

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 780 },
  insets: { top: 24, left: 0, right: 0, bottom: 16 },
};
const wrap = (ui: ReactNode, masked = false) => (
  <SafeAreaProvider initialMetrics={metrics}>
    <ThemeProvider override={buildTheme('ocean', 'day', masked)}>
      <ToastProvider>{ui}</ToastProvider>
    </ThemeProvider>
  </SafeAreaProvider>
);

async function freshDb() {
  const { client } = createTestSqlite();
  const db = drizzle(client as never, { schema }) as unknown as AppDb;
  await migrate(db, migrations);
  seedIfNeeded(db, 1);
  return db;
}

function addBank(db: AppDb, nickname = 'HDFC', last4 = '4821', type: 'bank' | 'card' = 'bank') {
  return db
    .insert(schema.accounts)
    .values({ type, nickname, last4, createdAt: 1 })
    .returning({ id: schema.accounts.id })
    .get().id;
}

function addSms(
  db: AppDb,
  p: {
    kind: 'income' | 'expense';
    amount: number;
    at: number;
    accountId: number;
    merchant?: string;
  },
) {
  return db
    .insert(schema.transactions)
    .values({
      kind: p.kind,
      amount: p.amount,
      occurredAt: p.at,
      accountId: p.accountId,
      merchant: p.merchant ?? null,
      source: 'sms',
      needsReview: true,
      createdAt: 1,
      updatedAt: 1,
    })
    .returning({ id: schema.transactions.id })
    .get().id;
}

const item = (p: Partial<BorrowItem>): BorrowItem => ({
  id: 1,
  direction: 'borrowed',
  person: 'Karthik S',
  amount: 400_000,
  paid: 0,
  borrowedOn: IST(2026, 11, 12),
  dueDate: IST(2026, 12, 31),
  receivedVia: 'bank',
  note: null,
  status: 'active',
  settledOn: null,
  lastMethod: null,
  lastAccount: null,
  ...p,
});

const form = (p: Partial<BorrowForm>): BorrowForm => ({
  direction: 'borrowed',
  person: 'Karthik S',
  amount: '1500',
  borrowedOn: NOW,
  plan: 'this_month',
  dueDay: null,
  receivedVia: 'cash',
  note: '',
  ...p,
});

describe('Screen 5 rules', () => {
  it('due buckets: overdue before today, then this month, next month, later', () => {
    expect(dueBucket(IST(2026, 11, 25), NOW)).toBe('overdue');
    expect(dueBucket(IST(2026, 12, 9), NOW)).toBe('overdue');
    expect(dueBucket(IST(2026, 12, 10), NOW)).toBe('this_month'); // due today is not overdue
    expect(dueBucket(IST(2026, 12, 31), NOW)).toBe('this_month');
    expect(dueBucket(IST(2027, 1, 31), NOW)).toBe('next_month');
    expect(dueBucket(IST(2027, 2, 1), NOW)).toBe('later');
    expect(dueBucket(null, NOW)).toBe('later');
  });

  it('summary equals Home "Borrowed due"; settled counts originals; never negative', () => {
    const list = [
      item({ id: 1, amount: 400_000, paid: 150_000, dueDate: IST(2026, 12, 31) }),
      item({ id: 2, person: 'Priya', amount: 300_000, dueDate: IST(2027, 1, 31) }),
      item({ id: 3, person: 'Arun M', amount: 250_000, dueDate: IST(2026, 11, 25) }),
      item({ id: 4, person: 'karthik s ', amount: 100_000, dueDate: IST(2027, 3, 31) }),
      item({ id: 5, person: 'Manoj', amount: 400_000, paid: 400_000, status: 'settled' }),
      item({ id: 6, person: 'Divya', amount: 250_000, paid: 250_000, status: 'settled' }),
    ];
    const s = borrowSummary(list, NOW);
    expect(s).toEqual({
      unpaid: 250_000 + 300_000 + 250_000 + 100_000,
      dueThisMonth: 250_000 + 250_000, // overdue counts as due this month, as on Home
      nextMonth: 300_000,
      settled: 650_000,
      people: 3, // "Karthik S" twice is one person
    });
    const home = borrowedDue(
      list.filter((b) => b.status === 'active'),
      monthRange(monthKeyOf(NOW)).end,
    );
    expect(home).toEqual({ total: s.unpaid, dueThisMonth: s.dueThisMonth });
    expect(sortActive(list.filter((b) => b.status === 'active')).map((b) => b.id)).toEqual([
      3, 1, 2, 4,
    ]);
    expect(repaidPct({ amount: 400_000, paid: 150_000 })).toBe(38);
    expect(repaidPct({ amount: 400_000, paid: 900_000 })).toBe(100);
  });

  it('5C amounts: full, half (rounds up), custom up to what is left', () => {
    expect(payAmount('full', 250_000, '')).toEqual({ ok: true, paise: 250_000 });
    expect(payAmount('half', 250_000, '')).toEqual({ ok: true, paise: 125_000 });
    expect(halfOf(101)).toBe(51);
    expect(halfOf(1)).toBe(1); // never a ₹0 payment
    expect(payAmount('custom', 250_000, '1,000')).toEqual({ ok: true, paise: 100_000 });
    expect(payAmount('custom', 250_000, '2500.01')).toEqual({ ok: false, error: 'tooMuch' });
    expect(payAmount('custom', 250_000, '')).toEqual({ ok: false, error: 'empty' });
    expect(payAmount('full', 0, '')).toEqual({ ok: false, error: 'zero' });
    expect(applyPayment({ amount: 400_000, paid: 150_000 }, 100_000)).toEqual({
      paid: 250_000,
      settled: false,
    });
    expect(applyPayment({ amount: 400_000, paid: 150_000 }, 250_000).settled).toBe(true);
  });

  it('5B form: name, amount and repay day are required; due date from the plan', () => {
    expect(validateBorrowForm(form({ person: '  ' }), NOW)).toEqual({ ok: false, error: 'person' });
    expect(validateBorrowForm(form({ amount: '' }), NOW)).toEqual({ ok: false, error: 'empty' });
    expect(validateBorrowForm(form({ amount: '0' }), NOW)).toEqual({ ok: false, error: 'zero' });
    expect(validateBorrowForm(form({ plan: 'custom' }), NOW)).toEqual({
      ok: false,
      error: 'dueDay',
    });
    const ok = validateBorrowForm(
      form({ person: '  Karthik   S ', amount: '₹1,500', note: '  Movie tickets ' }),
      NOW,
    );
    expect(ok).toEqual({
      ok: true,
      value: expect.objectContaining({
        person: 'Karthik S',
        amount: 150_000,
        dueDate: IST(2026, 12, 31),
        note: 'Movie tickets',
      }),
    });
    const next = validateBorrowForm(form({ plan: 'next_month' }), NOW);
    expect(next.ok && next.value.dueDate).toBe(IST(2027, 1, 31));
    const day5 = validateBorrowForm(form({ plan: 'custom', dueDay: 5 }), NOW);
    expect(day5.ok && day5.value.dueDate).toBe(IST(2027, 1, 5)); // 5th already passed
  });

  it('names: initials, suggestions; debits: best match first', () => {
    expect(initials('Karthik S')).toBe('KS');
    expect(initials('Priya (cousin)')).toBe('PC');
    expect(initials('arun')).toBe('A');
    const hist = [
      { person: 'Karthik S', entries: 2, lastOn: 3, allSettled: false },
      { person: 'Kavya R', entries: 1, lastOn: 5, allSettled: true },
      { person: 'Arun Kanna', entries: 1, lastOn: 9, allSettled: false },
    ];
    expect(personSuggestions(hist, 'ka').map((h) => h.person)).toEqual([
      'Kavya R',
      'Karthik S',
      'Arun Kanna',
    ]);
    expect(personSuggestions(hist, '')).toEqual([]);
    expect(personSuggestions(hist, 'karthik s')).toEqual([]); // already typed in full
    const debits = [
      { id: 1, amount: 200_000, occurredAt: 30, merchant: 'UPI to 98XXXXX210', accountId: 1 },
      { id: 2, amount: 250_000, occurredAt: 10, merchant: 'IMPS to K SURESH', accountId: 1 },
      { id: 3, amount: 250_000, occurredAt: 20, merchant: 'UPI to KARTHIK S', accountId: 1 },
    ];
    const r = rankDebits(debits, 250_000, 'Karthik S');
    expect(r.map((d) => [d.id, d.best])).toEqual([
      [3, true],
      [2, false],
      [1, false],
    ]);
    expect(rankDebits(debits, 999, 'Karthik S').some((d) => d.best)).toBe(false);
  });

  it('ledger names the linked rows; a repayment is not a self-transfer', () => {
    const bank = { id: 1, type: 'bank' as const, nickname: 'HDFC', last4: '4821' };
    const base: LedgerRow = {
      id: 1,
      kind: 'transfer',
      subtype: 'debt_repayment',
      amount: 250_000,
      occurredAt: 0,
      merchant: null,
      note: null,
      mode: null,
      upiApp: null,
      source: 'sms',
      ref: null,
      needsReview: false,
      account: bank,
      toAccount: null,
      category: null,
    };
    expect(kindLabel(base)).toBe('Debt repayment');
    expect(rowTitle(base)).toBe('Borrowed money repaid');
    expect(rowTitle({ ...base, merchant: 'UPI to KARTHIK S' })).toBe('UPI to KARTHIK S');
    const credit = { ...base, subtype: 'borrowed_in' as const, account: null, toAccount: bank };
    expect(kindLabel(credit)).toBe('Borrowed');
    expect(rowTitle(credit)).toBe('Borrowed money received');
    expect(bankFlowFor([base, credit], 1)).toEqual({
      inflow: 250_000,
      outflow: 250_000,
      net: 0,
      transfersOut: 0,
    });
    expect(monthSummary([base, credit])).toMatchObject({ income: 0, spent: 0 });
  });
});

describe('Screen 5 queries (real DB)', () => {
  it('5B links the bank credit SMS: it becomes borrowed_in, never income', async () => {
    const db = await freshDb();
    const bank = addBank(db);
    const card = addBank(db, 'Coral', '9012', 'card');
    const at = IST(2026, 12, 4, 10);
    const credit = addSms(db, { kind: 'income', amount: 150_000, at: at + H, accountId: bank });
    addSms(db, { kind: 'income', amount: 150_000, at, accountId: card }); // card refund: never offered
    expect(findBorrowCredit(db, 150_000, at)?.id).toBe(credit);
    expect(findBorrowCredit(db, 150_000, at + 3 * DAY)).toBeNull();
    const v = validateBorrowForm(form({ amount: '1500', receivedVia: 'bank', borrowedOn: at }), at);
    if (!v.ok) throw new Error('form');
    const id = saveBorrowing(db, v.value, credit, at);

    const rows = loadRows(db, monthRange('2026-12'));
    const linked = rows.find((r) => r.id === credit)!;
    expect(linked).toMatchObject({ kind: 'transfer', subtype: 'borrowed_in', needsReview: false });
    expect(linked.toAccount?.id).toBe(bank);
    expect(monthSummary(rows.filter((r) => r.id === credit)).income).toBe(0);
    expect(bankFlowFor(rows, bank).inflow).toBe(150_000);
    expect(findBorrowCredit(db, 150_000, at)).toBeNull();
    expect(listBorrowings(db, 'borrowed')[0]).toMatchObject({
      id,
      person: 'Karthik S',
      amount: 150_000,
      paid: 0,
      receivedVia: 'bank',
      status: 'active',
    });
  });

  it('5C: partial then final payment settles it; the linked debit is not spending', async () => {
    const db = await freshDb();
    const bank = addBank(db, 'HDFC');
    const card = addBank(db, 'Coral', '9012', 'card');
    const v = validateBorrowForm(form({ amount: '4000' }), NOW);
    if (!v.ok) throw new Error('form');
    const id = saveBorrowing(db, v.value, null, NOW);

    const debit = addSms(db, {
      kind: 'expense',
      amount: 250_000,
      at: NOW - H,
      accountId: bank,
      merchant: 'UPI to KARTHIK S',
    });
    addSms(db, { kind: 'expense', amount: 250_000, at: NOW - 20 * DAY, accountId: bank }); // too old
    addSms(db, { kind: 'expense', amount: 250_000, at: NOW - H, accountId: card }); // card swipe
    expect(listRepayDebits(db, NOW).map((d) => d.id)).toEqual([debit]);
    expect(monthSummary(loadRows(db, monthRange('2026-12'))).spent).toBe(500_000);

    expect(
      addPayment(
        db,
        {
          borrowingId: id,
          amount: 150_000,
          paidOn: NOW - 2 * DAY,
          method: 'cash',
          linkTxId: null,
          note: null,
        },
        NOW,
      ),
    ).toEqual({ settled: false });
    // Home "Borrowed due" sees the payment (the paid-sum query once matched the wrong id).
    expect(activeBorrowings(db)).toEqual([
      expect.objectContaining({ id, amount: 400_000, paid: 150_000 }),
    ]);
    expect(() =>
      addPayment(
        db,
        {
          borrowingId: id,
          amount: 250_001,
          paidOn: NOW,
          method: 'cash',
          linkTxId: null,
          note: null,
        },
        NOW,
      ),
    ).toThrow();
    expect(
      addPayment(
        db,
        {
          borrowingId: id,
          amount: 250_000,
          paidOn: NOW - H,
          method: 'bank',
          linkTxId: debit,
          note: 'Cleared',
        },
        NOW,
      ),
    ).toEqual({ settled: true });

    const rows = loadRows(db, monthRange('2026-12'));
    expect(rows.find((r) => r.id === debit)).toMatchObject({
      kind: 'transfer',
      subtype: 'debt_repayment',
    });
    expect(monthSummary(rows).spent).toBe(250_000); // only the card swipe is spending
    expect(listRepayDebits(db, NOW)).toEqual([]);

    const b = listBorrowings(db, 'borrowed')[0]!;
    expect(b).toMatchObject({
      status: 'settled',
      settledOn: NOW - H,
      paid: 400_000,
      lastMethod: 'bank',
      lastAccount: 'HDFC',
    });
    expect(listPayments(db, id).map((p) => [p.amount, p.method, p.account])).toEqual([
      [150_000, 'cash', null],
      [250_000, 'bank', 'HDFC'],
    ]);
    expect(activeBorrowings(db)).toEqual([]);
    expect(() =>
      addPayment(
        db,
        { borrowingId: id, amount: 1, paidOn: NOW, method: 'cash', linkTxId: null, note: null },
        NOW,
      ),
    ).toThrow();
  });

  it('lent entries are separate: never in Home "Borrowed due", and never link SMS', async () => {
    const db = await freshDb();
    const bank = addBank(db);
    const v = validateBorrowForm(
      form({ direction: 'lent', person: 'Ravi K', amount: '4000' }),
      NOW,
    );
    if (!v.ok) throw new Error('form');
    const id = saveBorrowing(db, v.value, null, NOW);
    const debit = addSms(db, { kind: 'expense', amount: 100_000, at: NOW - H, accountId: bank });
    addPayment(
      db,
      {
        borrowingId: id,
        amount: 100_000,
        paidOn: NOW,
        method: 'bank',
        linkTxId: debit,
        note: null,
      },
      NOW,
    );
    expect(loadRows(db, monthRange('2026-12')).find((r) => r.id === debit)?.kind).toBe('expense');
    expect(activeBorrowings(db)).toEqual([]);
    expect(listBorrowings(db, 'borrowed')).toEqual([]);
    expect(listBorrowings(db, 'lent')[0]).toMatchObject({ person: 'Ravi K', paid: 100_000 });
    expect(personHistory(db, 'lent')).toEqual([
      { person: 'Ravi K', entries: 1, lastOn: NOW, allSettled: false },
    ]);
  });

  it('3B "keep": editing a linked row never turns it back into spending', async () => {
    const db = await freshDb();
    const bank = addBank(db);
    const v = validateBorrowForm(form({ amount: '2500' }), NOW);
    if (!v.ok) throw new Error('form');
    const id = saveBorrowing(db, v.value, null, NOW);
    const debit = addSms(db, { kind: 'expense', amount: 250_000, at: NOW - H, accountId: bank });
    addPayment(
      db,
      {
        borrowingId: id,
        amount: 250_000,
        paidOn: NOW,
        method: 'bank',
        linkTxId: debit,
        note: null,
      },
      NOW,
    );
    const row = loadRows(db, monthRange('2026-12')).find((r) => r.id === debit)!;
    updateTx(
      db,
      row,
      {
        merchant: 'Karthik',
        categoryId: null,
        mode: null,
        upiApp: null,
        note: 'x',
        classification: 'keep',
      },
      NOW,
    );
    expect(loadRows(db, monthRange('2026-12')).find((r) => r.id === debit)).toMatchObject({
      kind: 'transfer',
      subtype: 'debt_repayment',
      merchant: 'Karthik',
    });
  });
});

describe('Screen 5 UI', () => {
  beforeEach(async () => {
    mockDb = await freshDb();
  });

  function seedEntries() {
    const now = Date.now();
    const mk = (p: Partial<BorrowForm>) => {
      const v = validateBorrowForm(form(p), now);
      if (!v.ok) throw new Error('form');
      return saveBorrowing(mockDb, v.value, null, now);
    };
    const k = mk({ person: 'Karthik S', amount: '4000', note: 'Train tickets to Madurai' });
    mk({ person: 'Priya (cousin)', amount: '3000', plan: 'next_month' });
    const a = mk({ person: 'Arun M', amount: '2500' });
    mockDb
      .update(schema.borrowings)
      .set({ dueDate: now - 10 * DAY })
      .where(eq(schema.borrowings.id, a))
      .run();
    addPayment(
      mockDb,
      { borrowingId: k, amount: 150_000, paidOn: now, method: 'cash', linkTxId: null, note: null },
      now,
    );
    const s = mk({ person: 'Manoj R', amount: '4000', note: 'Bike service' });
    addPayment(
      mockDb,
      { borrowingId: s, amount: 400_000, paidOn: now, method: 'cash', linkTxId: null, note: null },
      now,
    );
    return { k, a, s };
  }

  it('5E: day-1 empty state opens the add sheet', async () => {
    await render(wrap(<Borrowed />));
    expect(screen.getByText('Nothing borrowed right now')).toBeTruthy();
    expect(screen.getByTestId('bw-total')).toHaveTextContent('₹0');
    await fireEvent.press(screen.getByTestId('bw-empty-add'));
    expect(screen.getByTestId('bw-form')).toBeTruthy();
  });

  it('5A: totals, filter counts, overdue, progress; 5D settled; 5F masked', async () => {
    const { k, a, s } = seedEntries();
    await render(wrap(<Borrowed />));
    expect(screen.getByTestId('bw-total')).toHaveTextContent('₹8,000'); // 2,500 + 3,000 + 2,500
    expect(screen.getByText('3 people · kept out of your spending chart')).toBeTruthy();
    expect(screen.getByTestId('bw-settled')).toHaveTextContent('₹4,000');
    expect(screen.getByTestId(`bw-left-${k}`)).toHaveTextContent('₹2,500');
    expect(screen.getByText('₹1,500 repaid · 38%')).toBeTruthy();
    expect(within(screen.getByTestId(`bw-card-${a}`)).getByText('Overdue')).toBeTruthy();
    expect(screen.getByTestId('bw-filter-overdue')).toHaveTextContent(/Overdue\s*1/);

    await fireEvent.press(screen.getByTestId('bw-filter-overdue'));
    expect(screen.queryByTestId(`bw-card-${k}`)).toBeNull();
    expect(screen.getByTestId(`bw-card-${a}`)).toBeTruthy();

    await fireEvent.press(screen.getByTestId('bw-tab-settled'));
    expect(screen.getByTestId(`bw-settled-${s}`)).toBeTruthy();
    expect(screen.getByText('Paid as cash')).toBeTruthy();

    await render(wrap(<Borrowed />, true));
    expect(screen.queryByText('₹8,000')).toBeNull();
    expect(screen.queryByText(/₹1,500 repaid/)).toBeNull();
    expect(screen.getByText('₹ ••••• repaid · ••%')).toBeTruthy();
  });

  it('5G: I lent uses mirrored wording', async () => {
    await render(wrap(<Borrowed />));
    await fireEvent.press(screen.getByTestId('bw-dir-lent'));
    expect(screen.getByText('Total to get back')).toBeTruthy();
    expect(screen.getByText('Nobody owes you money')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('bw-empty-add'));
    expect(screen.getByTestId('bw-form')).toBeTruthy();
    expect(screen.getByText('Lent to')).toBeTruthy();
  });

  it('5B: validates, suggests past names, saves; not spending', async () => {
    seedEntries();
    const onClose = jest.fn();
    await render(wrap(<BorrowBody direction="borrowed" onClose={onClose} />));
    await fireEvent.press(screen.getByTestId('bw-save'));
    expect(screen.getByText('Enter an amount to save')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('bw-amount'), '1500');
    await fireEvent.press(screen.getByTestId('bw-save'));
    expect(screen.getByText('Enter the lender’s name')).toBeTruthy();
    await fireEvent(screen.getByTestId('bw-person'), 'focus');
    await fireEvent.changeText(screen.getByTestId('bw-person'), 'Ka');
    expect(screen.getByText('Karthik S')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('bw-suggest-0'));
    expect(screen.getByTestId('bw-person').props.value).toBe('Karthik S');
    expect(screen.getByTestId('bw-due-hint')).toHaveTextContent(/counts in “Due this month”/);
    await fireEvent.press(screen.getByTestId('bw-save'));
    expect(onClose).toHaveBeenCalled();
    const list = listBorrowings(mockDb, 'borrowed').filter((b) => b.person === 'Karthik S');
    expect(list).toHaveLength(2);
    expect(monthSummary(loadRows(mockDb, monthRange(monthKeyOf(Date.now()))))).toMatchObject({
      income: 0,
      spent: 0,
    });
  });

  it('5C: half by cash, then full by a linked bank debit settles it', async () => {
    const bank = addBank(mockDb, 'HDFC');
    const now = Date.now();
    const v = validateBorrowForm(form({ amount: '2500' }), now);
    if (!v.ok) throw new Error('form');
    const id = saveBorrowing(mockDb, v.value, null, now);
    const debit = addSms(mockDb, {
      kind: 'expense',
      amount: 125_000,
      at: now - H,
      accountId: bank,
      merchant: 'UPI to KARTHIK S',
    });

    const onClose = jest.fn();
    let b = listBorrowings(mockDb, 'borrowed')[0]!;
    await render(wrap(<PayBody item={b} onClose={onClose} />));
    expect(screen.getByText('Repay Karthik S')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('pay-choice-half'));
    expect(screen.getByTestId('pay-amount')).toHaveTextContent('₹1,250');
    await fireEvent.press(screen.getByTestId('pay-save'));
    expect(onClose).toHaveBeenCalledTimes(1);

    b = listBorrowings(mockDb, 'borrowed')[0]!;
    expect(b.paid).toBe(125_000);
    await render(wrap(<PayBody item={b} onClose={onClose} />));
    await fireEvent.press(screen.getByTestId('pay-method-bank'));
    expect(screen.getByText('Best match')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('pay-save'));
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(listBorrowings(mockDb, 'borrowed')[0]).toMatchObject({ id, status: 'settled' });
    expect(
      loadRows(mockDb, { start: now - DAY, end: now + DAY }).find((r) => r.id === debit),
    ).toMatchObject({ subtype: 'debt_repayment' });
  });

  it('5C: custom amount larger than what is left is refused', async () => {
    const now = Date.now();
    const v = validateBorrowForm(form({ amount: '2500' }), now);
    if (!v.ok) throw new Error('form');
    saveBorrowing(mockDb, v.value, null, now);
    const onClose = jest.fn();
    await render(wrap(<PayBody item={listBorrowings(mockDb, 'borrowed')[0]!} onClose={onClose} />));
    await fireEvent.press(screen.getByTestId('pay-choice-custom'));
    await fireEvent.changeText(screen.getByTestId('pay-custom'), '3000');
    await fireEvent.press(screen.getByTestId('pay-save'));
    expect(screen.getByText('More than what’s left')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('3B: "Link as borrowed money repayment" turns an expense into a repayment', async () => {
    const bank = addBank(mockDb, 'HDFC');
    const now = Date.now();
    const v = validateBorrowForm(form({ amount: '2500' }), now);
    if (!v.ok) throw new Error('form');
    saveBorrowing(mockDb, v.value, null, now);
    const debit = addSms(mockDb, {
      kind: 'expense',
      amount: 100_000,
      at: now - H,
      accountId: bank,
    });
    const range = { start: now - DAY, end: now + DAY };
    const row = loadRows(mockDb, range).find((r) => r.id === debit)!;
    await render(wrap(<TxDetailSheet row={row} onClose={jest.fn()} />));
    await fireEvent.press(screen.getByTestId('tx-link-borrow'));
    await fireEvent.press(screen.getByText('Karthik S · ₹2,500 left'));
    expect(loadRows(mockDb, range).find((r) => r.id === debit)).toMatchObject({
      kind: 'transfer',
      subtype: 'debt_repayment',
    });
    expect(listBorrowings(mockDb, 'borrowed')[0]?.paid).toBe(100_000);
    expect(listAccounts(mockDb).some((a) => a.id === bank)).toBe(true);
  });
});

// Keeps the borrowDueDate import honest: Home quick-add and 5B share the same due rule.
it('Add sheet and 5B use the same due-date rule', () => {
  expect(borrowDueDate('this_month', null, NOW)).toBe(IST(2026, 12, 31));
});
