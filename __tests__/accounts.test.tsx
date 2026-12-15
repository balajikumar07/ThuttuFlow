/**
 * Screen 6 (rules, real-DB queries, screen) and the 1D SMS permission fix.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { drizzle } from 'drizzle-orm/expo-sqlite';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AccountBody } from '@/components/accounts/AccountSheet';
import { BillBody } from '@/components/accounts/BillSheet';
import { LimitsBody, parseLimitField } from '@/components/accounts/LimitsSheet';
import { ToastProvider } from '@/components/Toast';
import type { AppDb } from '@/db/client';
import migrations from '@/db/migrations/migrations';
import {
  archiveAccount,
  findBillSms,
  getBudgets,
  saveAccount,
  saveBillPayment,
  saveBudgets,
} from '@/db/queries/accounts';
import { listAccounts, listCategories, loadRows } from '@/db/queries/ledger';
import * as schema from '@/db/schema';
import { seedIfNeeded } from '@/db/seed';
import {
  bankFlowFor,
  billAmount,
  cardUsage,
  limitRows,
  limitTone,
  minimumDue,
  sanitizeKeyword,
  validateAccountForm,
  type AccountForm,
} from '@/domain/accounts';
import { istStartOfDay, monthKeyOf, monthRange } from '@/domain/dates';
import { monthSummary } from '@/domain/home';
import type { LedgerRow } from '@/domain/ledger';
import { requestSmsPermission, withTimeout } from '@/platform/smsPermission';
import { useAccountsUi } from '@/state/accountsStore';
import { buildTheme, ThemeProvider } from '@/theme';

import Accounts, { artFor } from '../app/(tabs)/accounts';
import { createTestSqlite } from './helpers/nodeExpoSqlite';

let mockDb: AppDb;
const mockNavigate = jest.fn();
jest.mock('@/db/DbProvider', () => ({
  useDb: () => ({ db: mockDb, sqlite: {}, mode: 'dev-plain' }),
  useDbRestart: () => jest.fn(),
}));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    router: { navigate: (...a: unknown[]) => mockNavigate(...a), replace: jest.fn() },
    useFocusEffect: (cb: () => void) => useEffect(cb, [cb]),
  };
});

const IST = (y: number, m: number, d: number, h = 0) => istStartOfDay(y, m, d) + h * 3_600_000;

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 780 },
  insets: { top: 24, left: 0, right: 0, bottom: 16 },
};
const wrap = (ui: ReactNode, masked = false) => (
  <SafeAreaProvider initialMetrics={metrics}>
    <ThemeProvider override={buildTheme('heritage', 'dark', masked)}>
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

const form = (p: Partial<AccountForm>): AccountForm => ({
  type: 'bank',
  nickname: 'Salary Bank',
  bankName: 'HDFC Bank',
  last4: '4821',
  smsKeyword: '',
  smsTracking: true,
  limit: '',
  statementDay: null,
  dueDay: null,
  ...p,
});

const bank = { id: 1, type: 'bank' as const, nickname: 'HDFC', last4: '4821' };
const card = { id: 2, type: 'card' as const, nickname: 'Coral', last4: '9012' };
const sbi = { id: 3, type: 'bank' as const, nickname: 'SBI', last4: '0417' };
function row(p: Partial<LedgerRow>): LedgerRow {
  return {
    id: 1,
    kind: 'expense',
    subtype: null,
    amount: 1000,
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
    ...p,
  };
}

describe('Screen 6 rules', () => {
  it('bank flow counts transfers as moved money, listed separately', () => {
    const rows = [
      row({ kind: 'income', amount: 4_800_000 }),
      row({ kind: 'expense', amount: 1_200_000 }),
      row({ kind: 'transfer', subtype: 'card_bill', amount: 1_000_000, toAccount: card }),
      row({ kind: 'transfer', subtype: 'self_transfer', amount: 500_000, toAccount: sbi }),
      row({ kind: 'expense', amount: 99, account: sbi }),
    ];
    expect(bankFlowFor(rows, bank.id)).toEqual({
      inflow: 4_800_000,
      outflow: 2_700_000,
      net: 2_100_000,
      transfersOut: 1_500_000,
    });
    expect(bankFlowFor(rows, sbi.id)).toEqual({
      inflow: 500_000,
      outflow: 99,
      net: 499_901,
      transfersOut: 0,
    });
    // A bill payment never changes Spent.
    expect(monthSummary(rows).spent).toBe(1_200_099);
  });

  it('card utilisation colours and minimum due', () => {
    expect(cardUsage(840_000, 5_000_000)).toEqual({ pct: 17, available: 4_160_000, tone: 'ok' });
    expect(cardUsage(1_500_000, 5_000_000).tone).toBe('warn');
    expect(cardUsage(3_500_000, 5_000_000).tone).toBe('exp');
    expect(cardUsage(6_000_000, 5_000_000).available).toBe(0);
    expect(cardUsage(100, null)).toEqual({ pct: 0, available: 0, tone: 'ok' });
    expect(minimumDue(840_000)).toBe(42_000);
    expect(minimumDue(12_345)).toBe(700); // ₹6.17 → ₹7
    expect(minimumDue(0)).toBe(0);
    expect(billAmount('full', 840_000, '')).toBe(840_000);
    expect(billAmount('min', 840_000, '')).toBe(42_000);
    expect(billAmount('custom', 840_000, '5000')).toBe(500_000);
    expect(billAmount('custom', 840_000, '')).toBeNull();
    expect(billAmount('full', 0, '')).toBeNull();
  });

  it('monthly limits: teal < 80%, amber from 80%, red from 100%', () => {
    expect([79, 80, 99, 100, 140].map(limitTone)).toEqual(['ok', 'warn', 'warn', 'exp', 'exp']);
    const cats = [
      { id: 1, name: 'Food', icon: 'food', colorSlot: 0 },
      { id: 2, name: 'Shopping', icon: 'shop', colorSlot: 3 },
      { id: 3, name: 'Fuel', icon: 'fuel', colorSlot: 2 },
    ];
    const r = limitRows(
      cats,
      new Map([
        [1, 600_000],
        [2, 250_000],
      ]),
      new Map([
        [1, 536_000],
        [2, 298_000],
      ]),
    );
    expect(r.map((x) => [x.name, x.pct, x.tone, x.left])).toEqual([
      ['Shopping', 119, 'exp', -48_000],
      ['Food', 89, 'warn', 64_000],
    ]);
  });

  it('6B form keeps only 4 digits and needs card days', () => {
    expect(validateAccountForm(form({ last4: '123' }))).toEqual({
      ok: false,
      errors: { last4: true },
    });
    expect(validateAccountForm(form({ last4: '1234 5678 9012 4821' }))).toEqual({
      ok: false,
      errors: { last4: true },
    });
    // Banks whose SMS show only 3 digits: "X" + 3, typed as the SMS shows it.
    const x = validateAccountForm(form({ last4: 'x123' }));
    expect(x.ok && x.value.last4).toBe('X123');
    expect(validateAccountForm(form({ last4: 'X12' })).ok).toBe(false);
    expect(validateAccountForm(form({ nickname: ' ' }))).toEqual({
      ok: false,
      errors: { nickname: true },
    });
    expect(validateAccountForm(form({ type: 'card' }))).toEqual({
      ok: false,
      errors: { statementDay: true, dueDay: true },
    });
    const ok = validateAccountForm(
      form({ type: 'card', limit: '50,000', statementDay: 15, dueDay: 5, smsKeyword: 'ad-hdfcbk' }),
    );
    expect(ok).toEqual({
      ok: true,
      value: expect.objectContaining({
        creditLimit: 5_000_000,
        statementDay: 15,
        dueDay: 5,
        smsKeyword: 'AD-HDFCBK',
      }),
    });
    expect(sanitizeKeyword('vm-icicib!! 123456789')).toBe('VM-ICICIB123');
    expect(artFor(0)).toBe('pattern');
    expect(artFor(1)).toBe('gradient');
  });
});

describe('Screen 6 queries (real DB)', () => {
  it('add, edit and archive accounts; history stays', async () => {
    const db = await freshDb();
    const v = validateAccountForm(form({}));
    if (!v.ok) throw new Error('form');
    const id = saveAccount(db, v.value, null, 1);
    saveAccount(db, { ...v.value, nickname: 'Main Bank', smsTracking: false }, id, 2);
    expect(listAccounts(db).find((a) => a.id === id)).toMatchObject({
      nickname: 'Main Bank',
      bankName: 'HDFC Bank',
      last4: '4821',
      smsTracking: false,
    });
    db.insert(schema.transactions)
      .values({
        kind: 'expense',
        amount: 100,
        occurredAt: IST(2026, 12, 2),
        accountId: id,
        source: 'manual',
        createdAt: 1,
        updatedAt: 1,
      })
      .run();
    archiveAccount(db, id, 3);
    expect(listAccounts(db).some((a) => a.id === id)).toBe(false);
    expect(loadRows(db, monthRange('2026-12'))[0]?.account?.nickname).toBe('Main Bank');
    const cash = listAccounts(db).find((a) => a.type === 'cash')!;
    archiveAccount(db, cash.id, 4);
    expect(listAccounts(db).some((a) => a.id === cash.id)).toBe(true);
  });

  it('limits replace the whole set', async () => {
    const db = await freshDb();
    const [a, b] = listCategories(db).filter((c) => c.kind === 'expense');
    saveBudgets(
      db,
      new Map([
        [a!.id, 600_000],
        [b!.id, 300_000],
      ]),
    );
    saveBudgets(db, new Map([[b!.id, 400_000]]));
    expect([...getBudgets(db)]).toEqual([[b!.id, 400_000]]);
  });

  it('bill payment links the bank debit SMS, or adds a transfer; Spent never changes', async () => {
    const db = await freshDb();
    db.insert(schema.accounts)
      .values([
        { type: 'bank', nickname: 'Salary Bank', last4: '4821', createdAt: 1 },
        {
          type: 'card',
          nickname: 'Coral Card',
          last4: '9012',
          statementDay: 15,
          dueDay: 5,
          createdAt: 1,
        },
      ])
      .run();
    const acc = listAccounts(db);
    const bankId = acc.find((x) => x.type === 'bank')!.id;
    const cardId = acc.find((x) => x.type === 'card')!.id;
    const at = IST(2026, 12, 4, 10);
    db.insert(schema.transactions)
      .values({
        kind: 'expense',
        amount: 840_000,
        occurredAt: at - 3_600_000,
        accountId: bankId,
        source: 'sms',
        needsReview: true,
        createdAt: 1,
        updatedAt: 1,
      })
      .run();
    const m = findBillSms(db, bankId, 840_000, at);
    expect(m).not.toBeNull();
    expect(monthSummary(loadRows(db, monthRange('2026-12'))).spent).toBe(840_000);
    saveBillPayment(db, { fromId: bankId, cardId, amount: 840_000, at, linkTxId: m!.id }, at);
    let rows = loadRows(db, monthRange('2026-12'));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: 'transfer', subtype: 'card_bill', needsReview: false });
    expect(monthSummary(rows).spent).toBe(0);
    expect(findBillSms(db, bankId, 840_000, at)).toBeNull();

    saveBillPayment(db, { fromId: bankId, cardId, amount: 42_000, at, linkTxId: null }, at);
    rows = loadRows(db, monthRange('2026-12'));
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.kind === 'transfer')).toBe(true);
  });
});

describe('1D SMS permission (the "stuck on Allow" fix)', () => {
  it('Expo Go never asks (asking there can hang) and answers at once', async () => {
    await expect(requestSmsPermission({ inExpoGo: true, os: 'android' })).resolves.toBe(
      'unavailable',
    );
    await expect(requestSmsPermission({ inExpoGo: false, os: 'ios' })).resolves.toBe('unavailable');
  });
  it('a request that never answers falls back to denied', async () => {
    jest.useFakeTimers();
    const p = withTimeout(new Promise<string>(() => {}), 60_000, 'denied');
    jest.advanceTimersByTime(60_000);
    await expect(p).resolves.toBe('denied');
    jest.useRealTimers();
    await expect(withTimeout(Promise.reject(new Error('x')), 10, 'denied')).resolves.toBe('denied');
    await expect(withTimeout(Promise.resolve('granted'), 10, 'denied')).resolves.toBe('granted');
  });
});

describe('Screen 6 UI', () => {
  beforeEach(async () => {
    mockDb = await freshDb();
    mockNavigate.mockClear();
  });

  it('6B: adds a credit card with only the last 4 digits', async () => {
    const onClose = jest.fn();
    await render(wrap(<AccountBody account={null} defaultType="card" onClose={onClose} />));
    await fireEvent.press(screen.getByTestId('acct-save'));
    expect(screen.getByText('Enter 4 digits, or X and 3 digits, to save')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('acct-nickname'), 'Coral Card');
    await fireEvent.changeText(screen.getByTestId('acct-last4'), '4111 1111 1111 9012');
    expect(screen.getByTestId('acct-last4').props.value).toBe('4111');
    await fireEvent.changeText(screen.getByTestId('acct-last4'), '9012');
    await fireEvent.changeText(screen.getByTestId('acct-limit'), '50000');
    await fireEvent.press(screen.getByTestId('acct-save'));
    expect(screen.getAllByText('Pick a day')).toHaveLength(2);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('6A: shows banks, cards, dues and limits from the DB; masked hides amounts', async () => {
    mockDb
      .insert(schema.accounts)
      .values([
        {
          type: 'bank',
          nickname: 'Salary Bank',
          bankName: 'HDFC Bank',
          last4: '4821',
          createdAt: 1,
        },
        {
          type: 'card',
          nickname: 'Coral Card',
          bankName: 'HDFC',
          last4: '9012',
          creditLimit: 5_000_000,
          statementDay: 15,
          dueDay: 5,
          createdAt: 1,
        },
      ])
      .run();
    const acc = listAccounts(mockDb);
    const bankId = acc.find((x) => x.type === 'bank')!.id;
    const cardId = acc.find((x) => x.type === 'card')!.id;
    const food = listCategories(mockDb).find((c) => c.name === 'Food and dining')!.id;
    const now = Date.now();
    mockDb
      .insert(schema.transactions)
      .values([
        {
          kind: 'income',
          amount: 4_800_000,
          occurredAt: now - 1000,
          accountId: bankId,
          source: 'sms',
          createdAt: 1,
          updatedAt: 1,
        },
        {
          kind: 'expense',
          amount: 840_000,
          occurredAt: now - 1000,
          accountId: cardId,
          categoryId: food,
          source: 'sms',
          createdAt: 1,
          updatedAt: 1,
        },
      ])
      .run();
    saveBudgets(mockDb, new Map([[food, 600_000]]));

    await render(wrap(<Accounts />));
    expect(screen.getByTestId('acc-in')).toHaveTextContent('+₹48,000');
    expect(screen.getByTestId('acc-dues')).toHaveTextContent('₹8,400');
    expect(screen.getByText('Salary Bank')).toBeTruthy();
    expect(screen.getByText('SMS active')).toBeTruthy();
    expect(screen.getByText('17% used')).toBeTruthy();
    expect(screen.getByText('Over limit')).toBeTruthy();
    expect(screen.getByText('140%')).toBeTruthy();
    await fireEvent.press(screen.getByTestId(`bank-ledger-${bankId}`));
    expect(mockNavigate).toHaveBeenCalledWith('/ledger');

    await render(wrap(<Accounts />, true));
    expect(screen.queryByText('+₹48,000')).toBeNull();
    expect(screen.queryByText('17% used')).toBeNull();
    expect(screen.getByText('••% used')).toBeTruthy();
  });

  it('Home "Add card" opens the add sheet on Accounts', async () => {
    useAccountsUi.getState().requestAdd('card');
    await render(wrap(<Accounts />));
    await act(async () => {});
    expect(screen.getByTestId('account-form')).toBeTruthy();
    expect(useAccountsUi.getState().pendingAdd).toBeNull();
  });

  it('6C: logs the full bill as a transfer', async () => {
    mockDb
      .insert(schema.accounts)
      .values([
        { type: 'bank', nickname: 'Salary Bank', last4: '4821', createdAt: 1 },
        { type: 'card', nickname: 'Coral Card', last4: '9012', createdAt: 1 },
      ])
      .run();
    const acc = listAccounts(mockDb);
    const banks = acc.filter((a) => a.type === 'bank');
    const c = acc.find((a) => a.type === 'card')!;
    const onClose = jest.fn();
    await render(
      wrap(
        <BillBody
          card={{ ...c, unbilled: 840_000, dueLabel: '5 Jan' }}
          banks={banks}
          onClose={onClose}
        />,
      ),
    );
    expect(screen.getByText('Full ₹8,400')).toBeTruthy();
    expect(screen.getByText('Minimum ₹420')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('bill-save'));
    expect(onClose).toHaveBeenCalled();
    const rows = loadRows(mockDb, monthRange(monthKeyOf(Date.now())));
    expect(rows[0]).toMatchObject({ kind: 'transfer', subtype: 'card_bill', amount: 840_000 });
  });

  it('6E: set a limit, reject a bad one', async () => {
    const food = listCategories(mockDb).find((c) => c.name === 'Food and dining')!.id;
    const onClose = jest.fn();
    await render(wrap(<LimitsBody spent={new Map()} onClose={onClose} />));
    await fireEvent.press(screen.getByTestId(`limit-set-${food}`));
    await fireEvent.changeText(screen.getByTestId(`limit-${food}`), '6000');
    await fireEvent.press(screen.getByTestId('limits-save'));
    expect(getBudgets(mockDb).get(food)).toBe(600_000);
    expect(onClose).toHaveBeenCalled();
    expect(parseLimitField('')).toBeNull();
    expect(parseLimitField('0')).toBe('bad');
    expect(parseLimitField('1,500')).toBe(150_000);
  });
});
