/**
 * Screens 0, 2, 3 and 4 rendered on a real migrated database.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { drizzle } from 'drizzle-orm/expo-sqlite';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AddBody } from '@/components/add/AddEntrySheet';
import { LockScreen } from '@/components/lock/LockScreen';
import { ToastProvider } from '@/components/Toast';
import type { AppDb } from '@/db/client';
import migrations from '@/db/migrations/migrations';
import { listAccounts, listCategories, loadRows } from '@/db/queries/ledger';
import { getSettings, setSetting } from '@/db/queries/settings';
import * as schema from '@/db/schema';
import { seedIfNeeded } from '@/db/seed';
import { monthKeyOf, monthRange } from '@/domain/dates';
import { useAddSheet } from '@/state/addSheetStore';
import { useLedgerStore } from '@/state/ledgerStore';
import { useLockStore } from '@/state/lockStore';
import { useUiStore } from '@/state/uiStore';
import { buildTheme, ThemeProvider } from '@/theme';

import Home from '../app/(tabs)/home';
import Ledger from '../app/(tabs)/ledger';

import { createTestSqlite } from './helpers/nodeExpoSqlite';

let mockDb: AppDb;
const mockNavigate = jest.fn();
jest.mock('@/db/DbProvider', () => ({
  useDb: () => ({ db: mockDb, sqlite: {}, mode: 'dev-plain' }),
  useDbRestart: () => jest.fn(),
}));
jest.mock('@/db/client', () => ({ eraseDatabase: jest.fn() }));
jest.mock('expo-router', () => ({
  router: { navigate: (...a: unknown[]) => mockNavigate(...a), replace: jest.fn() },
}));
const mockCheckPin = jest.fn(async (pin: string) => pin === '2580');
const mockSavePin = jest.fn(async () => {});
jest.mock('@/security/pinStore', () => ({
  checkPin: (p: string) => mockCheckPin(p),
  savePin: () => mockSavePin(),
  deletePin: jest.fn(),
}));
const mockDevice = { secure: true, ok: true };
jest.mock('@/security/deviceAuth', () => ({
  biometricReady: async () => false,
  deviceSecure: async () => mockDevice.secure,
  askBiometric: async () => false,
  askDevice: async () => mockDevice.ok,
}));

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
  setSetting(db, 'onboarded', true);
  return db;
}

const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));
async function typePin(digits: string) {
  for (const d of digits) await fireEvent.press(screen.getByTestId(`pin-${d}`));
}

beforeEach(async () => {
  mockDb = await freshDb();
  mockNavigate.mockClear();
  mockCheckPin.mockClear();
  mockSavePin.mockClear();
  mockDevice.secure = true;
  mockDevice.ok = true;
  useLockStore.setState({ locked: true, authBusy: false, armed: false });
  useUiStore.setState({ masked: false });
});

describe('Screen 0: app lock', () => {
  it('the right PIN unlocks', async () => {
    await render(wrap(<LockScreen txCount={() => 0} />));
    expect(screen.getByText('Enter your 4-digit PIN')).toBeTruthy();
    await typePin('2580');
    await wait(0);
    expect(mockCheckPin).toHaveBeenCalledWith('2580');
    expect(useLockStore.getState().locked).toBe(false);
  });

  it('a wrong PIN shows the error, then 5 wrong PINs pause (and survive in settings)', async () => {
    await render(wrap(<LockScreen txCount={() => 0} />));
    await typePin('1111');
    await wait(0);
    expect(screen.getByTestId('lock-wrong')).toBeTruthy();
    for (let i = 0; i < 4; i++) {
      await wait(700);
      await typePin('1111');
      await wait(0);
    }
    expect(screen.getByTestId('lock-countdown')).toBeTruthy();
    expect(screen.getByText('Too many attempts')).toBeTruthy();
    expect(screen.getByText(/Next pause: 1 minute/)).toBeTruthy();
    const s = getSettings(mockDb);
    expect(s.lock_level).toBe(1);
    expect(s.lock_until).not.toBeNull();
    // Keys do nothing during the pause.
    mockCheckPin.mockClear();
    await wait(700);
    await typePin('2580');
    expect(mockCheckPin).not.toHaveBeenCalled();
    expect(useLockStore.getState().locked).toBe(true);
  });

  it('Forgot PIN: verify with the phone, choose a new PIN, done', async () => {
    await render(wrap(<LockScreen txCount={() => 7} />));
    await fireEvent.press(screen.getByTestId('lock-forgot'));
    await wait(0);
    expect(screen.getByText('Reset your PIN')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('lock-verify'));
    await wait(0);
    expect(screen.getByText('Choose a new PIN')).toBeTruthy();
    await typePin('4826');
    await typePin('4826');
    await wait(0);
    expect(mockSavePin).toHaveBeenCalled();
    expect(screen.getByText('PIN updated')).toBeTruthy();
    expect(screen.getByText('7')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('lock-open'));
    expect(useLockStore.getState().locked).toBe(false);
  });

  it('Forgot PIN with no screen lock shows the last-resort options', async () => {
    mockDevice.secure = false;
    await render(wrap(<LockScreen txCount={() => 0} />));
    await fireEvent.press(screen.getByTestId('lock-forgot'));
    await wait(0);
    expect(screen.getByTestId('lock-cant')).toBeTruthy();
    expect(screen.getByText('Erase all data and start fresh')).toBeTruthy();
  });
});

describe('Screen 4: Add entry', () => {
  it('saves an expense and shows the toast', async () => {
    useAddSheet.setState({ open: true, tab: 'exp', cash: true, session: 1 });
    await render(wrap(<AddBody />));
    await fireEvent.press(screen.getByTestId('add-save'));
    expect(screen.getByText('Enter an amount to save')).toBeTruthy();
    for (const k of ['3', '4', '9', '.', '5']) await fireEvent.press(screen.getByTestId(`ak-${k}`));
    expect(screen.getByTestId('add-amount')).toHaveTextContent('−₹349.5');
    await fireEvent.press(screen.getByTestId('add-save'));
    expect(screen.getByText('Pick a category')).toBeTruthy();
    const food = listCategories(mockDb).find((c) => c.name === 'Food and dining')!;
    await fireEvent.press(screen.getByTestId(`add-cat-${food.id}`));
    await fireEvent.press(screen.getByTestId('add-save'));
    const rows = loadRows(mockDb, monthRange(monthKeyOf(Date.now())));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      kind: 'expense',
      amount: 34_950,
      account: expect.objectContaining({ type: 'cash' }),
    });
    expect(useAddSheet.getState().open).toBe(false);
    expect(screen.getByText('Expense saved · −₹349.50 · Food and dining')).toBeTruthy();
  });

  it('saves a card bill as a transfer', async () => {
    useAddSheet.setState({ open: true, tab: 'xfer', cash: false, session: 2 });
    await render(wrap(<AddBody />));
    expect(
      screen.getByText(
        'Card bill payments never count as spending — your card swipes already did.',
      ),
    ).toBeTruthy();
    for (const k of ['1', '0', '0', '0', '0']) await fireEvent.press(screen.getByTestId(`ak-${k}`));
    await fireEvent.press(screen.getByTestId('add-save'));
    const rows = loadRows(mockDb, monthRange(monthKeyOf(Date.now())));
    expect(rows[0]).toMatchObject({ kind: 'transfer', subtype: 'card_bill', amount: 1_000_000 });
  });

  it('borrowed needs a lender and never creates a transaction', async () => {
    useAddSheet.setState({ open: true, tab: 'bor', cash: false, session: 3 });
    await render(wrap(<AddBody />));
    await fireEvent.press(screen.getByTestId('ak-5'));
    await fireEvent.press(screen.getByTestId('add-save'));
    expect(screen.getByText('Enter the lender’s name')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('add-lender'), 'Karthik S');
    await fireEvent.press(screen.getByTestId('add-save'));
    expect(loadRows(mockDb, monthRange(monthKeyOf(Date.now())))).toHaveLength(0);
    expect(mockDb.select().from(schema.borrowings).all()).toHaveLength(1);
  });
});

function seedMonth(db: AppDb) {
  const now = Date.now();
  const acc = listAccounts(db);
  const cats = listCategories(db);
  const bank = acc.find((a) => a.type === 'bank')!.id;
  const card = acc.find((a) => a.type === 'card')!.id;
  const food = cats.find((c) => c.name === 'Food and dining')!.id;
  const base = { source: 'sms' as const, createdAt: now, updatedAt: now, occurredAt: now - 60_000 };
  db.insert(schema.transactions)
    .values([
      {
        ...base,
        kind: 'income',
        amount: 4_800_000,
        accountId: bank,
        merchant: 'Salary — December',
      },
      {
        ...base,
        kind: 'expense',
        amount: 34_950,
        accountId: bank,
        categoryId: food,
        merchant: 'Swiggy',
        upiApp: 'GPay',
      },
      {
        ...base,
        kind: 'transfer',
        subtype: 'card_bill',
        amount: 1_000_000,
        accountId: bank,
        toAccountId: card,
      },
      {
        ...base,
        kind: 'expense',
        amount: 50_000,
        accountId: bank,
        merchant: 'Unknown payee',
        needsReview: true,
      },
    ])
    .run();
}

describe('Screen 2: Home', () => {
  it('shows net, income and spent from the database; the eye masks every amount', async () => {
    seedMonth(mockDb);
    await render(wrap(<Home />));
    expect(screen.getByTestId('home-net')).toHaveTextContent('₹47,150.50');
    expect(screen.getAllByText('−₹849.50').length).toBeGreaterThan(0);
    expect(screen.getByTestId('home-review')).toBeTruthy();
    expect(screen.getByText('Coral Card')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('home-bell'));
    expect(useLedgerStore.getState().filter.review).toBe(true);
    expect(mockNavigate).toHaveBeenCalledWith('/ledger');

    await render(wrap(<Home />, true));
    expect(screen.queryByText('₹47,150.50')).toBeNull();
    expect(screen.getAllByText('₹ •••••').length).toBeGreaterThan(3);
  });

  it('empty month shows the empty states', async () => {
    await render(wrap(<Home />));
    expect(screen.getByText('No transactions yet')).toBeTruthy();
    expect(screen.getByText(/No expenses tracked yet/)).toBeTruthy();
  });
});

describe('Screen 3: Ledger', () => {
  it('lists the month, filters by search and type, opens the detail sheet', async () => {
    seedMonth(mockDb);
    useLedgerStore.getState().open(monthKeyOf(Date.now()));
    await render(wrap(<Ledger />));
    expect(screen.getByTestId('ledger-count')).toHaveTextContent('4 txns');
    expect(screen.getAllByText('+₹48,000').length).toBeGreaterThan(0);
    expect(screen.getAllByText('−₹849.50').length).toBeGreaterThan(0);

    await fireEvent.changeText(screen.getByTestId('ledger-search'), 'swig');
    expect(screen.getByTestId('ledger-count')).toHaveTextContent('1 txn');
    await fireEvent.changeText(screen.getByTestId('ledger-search'), 'zzz');
    expect(screen.getByTestId('ledger-nomatch')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('ledger-clear'));
    expect(screen.getByTestId('ledger-count')).toHaveTextContent('4 txns');

    const swiggy = loadRows(mockDb, monthRange(monthKeyOf(Date.now()))).find(
      (r) => r.merchant === 'Swiggy',
    )!;
    await fireEvent.press(screen.getByTestId(`tx-${swiggy.id}`));
    expect(screen.getByText('Transaction details')).toBeTruthy();
    expect(screen.getByText('Parsed locally — raw SMS discarded')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('tx-class-self'));
    await fireEvent.press(screen.getByTestId('tx-save'));
    expect(screen.getByText('Changes saved')).toBeTruthy();
    const after = loadRows(mockDb, monthRange(monthKeyOf(Date.now()))).find(
      (r) => r.id === swiggy.id,
    )!;
    expect(after).toMatchObject({ kind: 'transfer', subtype: 'self_transfer' });
  });

  it('empty month', async () => {
    useLedgerStore.getState().open(monthKeyOf(Date.now()));
    await render(wrap(<Ledger />));
    expect(screen.getByTestId('ledger-empty')).toBeTruthy();
  });

  it('smart search: plain words become removable chips; "where do i put" offers a category', async () => {
    seedMonth(mockDb);
    useLedgerStore.getState().open(monthKeyOf(Date.now()));
    await render(wrap(<Ledger />));
    const box = screen.getByTestId('ledger-search');

    await fireEvent.changeText(box, 'food spent above 300');
    expect(screen.getByTestId('ledger-smart-category')).toHaveTextContent('Food and dining');
    expect(screen.getByTestId('ledger-smart-amount')).toHaveTextContent('Above ₹300');
    expect(screen.getByTestId('ledger-count')).toHaveTextContent('1 txn');
    // Removing the amount chip cuts it from the search text.
    await fireEvent.press(screen.getByTestId('ledger-smart-amount'));
    expect(useLedgerStore.getState().filter.q).toBe('food spent');

    // A shop name: that shop only, with its usual category offered.
    await fireEvent.changeText(box, 'swiggy');
    expect(screen.getByTestId('ledger-hint')).toHaveTextContent(/swiggy usually goes in Food and dining/);
    await fireEvent.press(screen.getByTestId('ledger-hint-all'));
    expect(useLedgerStore.getState().filter.q).toBe('');
    expect(useLedgerStore.getState().filter.categoryId).not.toBeNull();

    // "Where do I put …": the Add sheet opens on that category.
    useLedgerStore.getState().clear();
    await fireEvent.changeText(screen.getByTestId('ledger-search'), 'where do i put gym fees');
    expect(screen.getByTestId('ledger-hint')).toHaveTextContent(/Goes in Health and gym/);
    await fireEvent.press(screen.getByTestId('ledger-hint-add'));
    const add = useAddSheet.getState();
    expect(add.open).toBe(true);
    expect(add.categoryId).not.toBeNull();

    // A date with no entries: "No match", not "No transactions yet".
    await fireEvent.changeText(screen.getByTestId('ledger-search'), 'in 2020');
    expect(screen.getByTestId('ledger-nomatch')).toBeTruthy();
    expect(screen.getByTestId('ledger-chip-month')).toHaveTextContent('2020');
  });
});
