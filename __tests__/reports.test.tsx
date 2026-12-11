/**
 * Screen 8: statement periods, filters, CSV and PDF HTML, the encrypted backup format,
 * dump / restore on a real DB, the 2D reminder rule, and the 8A / 8F / 8G UI.
 */
/// <reference types="node" />
import { randomBytes } from 'node:crypto';

import { fireEvent, render, screen } from '@testing-library/react-native';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/expo-sqlite';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { BackupBody, cleanBackupName } from '@/components/reports/BackupSheet';
import { RestoreBody } from '@/components/reports/RestoreSheet';
import { ToastProvider } from '@/components/Toast';
import { dumpAll, restoreAll, SCHEMA_VERSION } from '@/db/backup';
import type { AppDb } from '@/db/client';
import migrations from '@/db/migrations/migrations';
import { addRole, listRoles } from '@/db/queries/profile';
import { listCategories, loadRows } from '@/db/queries/ledger';
import { firstTxTs, loadSettlements, txAddedSince } from '@/db/queries/reports';
import { getSettings, setSetting } from '@/db/queries/settings';
import * as schema from '@/db/schema';
import { seedIfNeeded } from '@/db/seed';
import {
  BackupError,
  backupRoundsFor,
  BACKUP_MAX_ROUNDS,
  BACKUP_MIN_ROUNDS,
  decryptBackup,
  encryptBackup,
  readBackupHeader,
  type EncryptOptions,
} from '@/domain/backup';
import { istStartOfDay } from '@/domain/dates';
import type { LedgerRow } from '@/domain/ledger';
import {
  backupName,
  backupNudge,
  buildCsv,
  calendarCells,
  csvCell,
  dayCount,
  defaultPeriod,
  escapeHtml,
  filterByAccounts,
  monthChoices,
  passwordStrength,
  periodFileTag,
  periodLabel,
  periodRange,
  plainAmount,
  preview,
  snoozeUntil,
  sortRows,
  statementHtml,
  statementName,
  yearChoices,
  type ReportPeriod,
} from '@/domain/reports';
import { buildTheme, ThemeProvider } from '@/theme';

import Reports from '../app/(tabs)/reports';
import { createTestSqlite } from './helpers/nodeExpoSqlite';

let mockDb: AppDb;
jest.mock('@/db/DbProvider', () => ({
  useDb: () => ({ db: mockDb, sqlite: {}, mode: 'dev-plain' }),
  useDbRestart: () => jest.fn(),
}));
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), replace: jest.fn(), push: jest.fn(), back: jest.fn() },
}));

const H = 3_600_000;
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

const acc = (id: number, type: 'bank' | 'card' | 'cash' = 'bank') => ({
  id,
  type,
  nickname: id === 1 ? 'HDFC' : 'Coral',
  last4: id === 1 ? '4821' : '9012',
});

const row = (p: Partial<LedgerRow>): LedgerRow => ({
  id: 1,
  kind: 'expense',
  subtype: null,
  amount: 12_050,
  occurredAt: IST(2026, 12, 3, 10),
  merchant: 'Swiggy',
  note: null,
  mode: 'UPI',
  upiApp: 'GPay',
  source: 'sms',
  ref: '123456',
  needsReview: false,
  account: acc(1),
  toAccount: null,
  category: { id: 1, kind: 'expense', name: 'Food and dining', icon: 'food', colorSlot: 0, systemCode: null },
  ...p,
});

const period = (p: Partial<ReportPeriod>): ReportPeriod => ({ ...defaultPeriod(NOW), ...p });

describe('periods and names', () => {
  it('labels, tags and names each period', () => {
    expect(periodLabel(period({ mode: 'month', month: '2026-12' }))).toBe('Dec 2026');
    expect(periodLabel(period({ mode: 'year', year: 2026 }))).toBe('Year 2026');
    const c = period({ mode: 'custom', from: { y: 2026, m: 12, d: 1 }, to: { y: 2026, m: 12, d: 4 } });
    expect(periodLabel(c)).toBe('01 – 04 Dec 2026');
    expect(periodFileTag(c)).toBe('01Dec-04Dec-2026');
    expect(statementName(period({ mode: 'month', month: '2026-12' }), 'csv')).toBe('ThuttuFlow_Statement_Dec-2026.csv');
    expect(statementName(period({ mode: 'year', year: 2026 }), 'pdf')).toBe('ThuttuFlow_Statement_2026.pdf');
    const cross = period({ mode: 'custom', from: { y: 2025, m: 12, d: 28 }, to: { y: 2026, m: 1, d: 4 } });
    expect(periodLabel(cross)).toBe('28 Dec 2025 – 04 Jan 2026');
    expect(periodFileTag(cross)).toBe('28Dec2025-04Jan2026');
    expect(backupName(NOW)).toBe('ThuttuFlow-backup-10Dec2026.thuttu');
  });

  it('builds IST ranges; custom ranges include both days and may be reversed', () => {
    const c = period({ mode: 'custom', from: { y: 2026, m: 12, d: 4 }, to: { y: 2026, m: 12, d: 1 } });
    expect(periodRange(c)).toEqual({ start: IST(2026, 12, 1), end: IST(2026, 12, 5) });
    expect(dayCount({ y: 2026, m: 12, d: 1 }, { y: 2026, m: 12, d: 4 })).toBe(4);
    expect(periodRange(period({ mode: 'year', year: 2026 }))).toEqual({
      start: IST(2026, 1, 1),
      end: IST(2027, 1, 1),
    });
  });

  it('disables future months and marks the year before data as before tracking', () => {
    const months = monthChoices(2026, NOW);
    expect(months[0]).toEqual({ key: '2026-12', label: 'Dec 2026', disabled: false });
    expect(monthChoices(2027, NOW).every((m) => m.disabled)).toBe(true);
    expect(yearChoices(IST(2026, 12, 2), NOW)).toEqual([
      { year: 2026, before: false },
      { year: 2025, before: true },
    ]);
  });

  it('lays out a Monday-first calendar', () => {
    // 1 Dec 2026 is a Tuesday: one empty cell first.
    const cells = calendarCells(2026, 12);
    expect(cells[0]).toBeNull();
    expect(cells[1]).toBe(1);
    expect(cells).toHaveLength(32);
  });
});

describe('filters, preview and CSV', () => {
  const rows = [
    row({ id: 1 }),
    row({ id: 2, kind: 'income', amount: 5_000_000, merchant: 'Salary', occurredAt: IST(2026, 12, 1, 9) }),
    row({
      id: 3,
      kind: 'transfer',
      subtype: 'card_bill',
      amount: 1_000_000,
      account: acc(1),
      toAccount: acc(2, 'card'),
      occurredAt: IST(2026, 12, 5),
      merchant: null,
    }),
    row({ id: 4, account: acc(2, 'card'), amount: 60_000, merchant: '=HYPERLINK("x")' }),
  ];

  it('keeps rows touching a selected account, either side of a transfer', () => {
    expect(filterByAccounts(rows, new Set([2]), false).map((r) => r.id)).toEqual([3, 4]);
    expect(filterByAccounts(rows, new Set(), false)).toEqual([]);
  });

  it('sorts oldest first by default and reverses on request', () => {
    expect(sortRows(rows, false).map((r) => r.id)).toEqual([2, 1, 4, 3]);
    expect(sortRows(rows, true).map((r) => r.id)).toEqual([3, 4, 1, 2]);
  });

  it('never counts transfers or settlements as income or spending', () => {
    const s = [{ id: 1, paidOn: 1, person: 'Ravi', direction: 'borrowed' as const, amount: 99_999, method: 'cash' as const, note: null }];
    const p = preview(rows, s);
    expect(p.count).toBe(5);
    expect(p.settlements).toBe(1);
    expect(p.summary.income).toBe(5_000_000);
    expect(p.summary.spent).toBe(12_050 + 60_000);
  });

  it('writes a clean, safe CSV', () => {
    expect(plainAmount(12_050)).toBe('120.50');
    expect(plainAmount(5)).toBe('0.05');
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('=1+1')).toBe("'=1+1");
    expect(csvCell('-5')).toBe("'-5");
    const csv = buildCsv(sortRows(rows, false), [], 'Dec 2026');
    expect(csv.startsWith('﻿Date,Time,Description,Account,Category,Type,Mode,UPI app,Debit,Credit,Note,Reference')).toBe(true);
    const lines = csv.split('\r\n');
    expect(lines[1]).toBe('2026-12-01,09:00,Salary,HDFC ••4821,Food and dining,Credit,UPI,GPay,,50000.00,,123456');
    expect(csv).toContain('Card bill');
    expect(csv).toContain('HDFC ••4821 → Coral ••9012');
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain('Total spent,,,720.50');
    expect(csv).not.toContain('Borrowed settlements');
    const withS = buildCsv(rows, [{ id: 1, paidOn: IST(2026, 12, 6), person: 'Ravi', direction: 'lent', amount: 50_000, method: 'bank', note: null }], 'x');
    expect(withS).toContain('Borrowed settlements');
    expect(withS).toContain('2026-12-06,Ravi,Repaid to me,500.00,Bank,');
  });

  it('escapes the PDF HTML and keeps it offline', () => {
    expect(escapeHtml('<b>&"\'')).toBe('&lt;b&gt;&amp;&quot;&#39;');
    const day = buildTheme('ocean', 'day');
    const html = statementHtml(
      { period: 'Dec 2026', accounts: 'All accounts', generatedAt: NOW, rows: [row({ merchant: '<script>x</script>' })], settlements: [] },
      { ...day.c, chart: day.chart },
    );
    expect(html).not.toContain('<script>x');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('Generated on device by Thuttu Flow');
    expect(html).not.toMatch(/https?:\/\//);
  });
});

describe('backup password and reminder', () => {
  it('rates password strength with an 8-character minimum', () => {
    expect(passwordStrength('short').level).toBe(0);
    expect(passwordStrength('abcdefgh').label).toBe('Weak');
    expect(passwordStrength('abcdefghijkl').label).toBe('Fair');
    expect(passwordStrength('Abcdefghij1!').label).toBe('Very strong');
  });

  it('shows the 2D reminder after 30 days or never, unless snoozed or empty', () => {
    const DAY = 24 * H;
    expect(backupNudge({ last_backup_ts: null, backup_snooze_until: null }, 0, NOW).show).toBe(false);
    expect(backupNudge({ last_backup_ts: null, backup_snooze_until: null }, 3, NOW)).toEqual({ show: true, days: null });
    expect(backupNudge({ last_backup_ts: NOW - 29 * DAY, backup_snooze_until: null }, 3, NOW).show).toBe(false);
    expect(backupNudge({ last_backup_ts: NOW - 34 * DAY, backup_snooze_until: null }, 3, NOW)).toEqual({ show: true, days: 34 });
    expect(backupNudge({ last_backup_ts: null, backup_snooze_until: snoozeUntil(NOW, 7) }, 3, NOW).show).toBe(false);
    expect(backupNudge({ last_backup_ts: null, backup_snooze_until: snoozeUntil(NOW - 8 * DAY, 7) }, 3, NOW).show).toBe(true);
  });

  it('cleans the backup file name', () => {
    expect(cleanBackupName('my backup!.thuttu', 'x.thuttu')).toBe('mybackup.thuttu');
    expect(cleanBackupName('', 'x.thuttu')).toBe('x.thuttu');
  });
});

describe('encrypted backup format', () => {
  const opts = (p: Partial<EncryptOptions> = {}): EncryptOptions => ({
    password: 'correct horse 1',
    hint: 'the horse',
    rounds: 1_000,
    createdAt: NOW,
    appVersion: '1.0.0',
    schema: SCHEMA_VERSION,
    randomBytes: (n) => new Uint8Array(randomBytes(n)),
    ...p,
  });
  const payload = { tables: { accounts: [{ id: 1, nickname: 'HDFC ₹' }] }, settings: { theme: 'heritage' } };

  it('round-trips and exposes only the plain header', async () => {
    const bytes = await encryptBackup(payload, opts());
    const head = readBackupHeader(bytes);
    expect(head.hint).toBe('the horse');
    expect(head.createdAt).toBe(NOW);
    expect(Buffer.from(bytes).includes(Buffer.from('HDFC'))).toBe(false);
    const out = await decryptBackup(bytes, 'correct horse 1', SCHEMA_VERSION);
    expect(out.payload).toEqual(payload);
  });

  it('rejects a wrong password, a changed header, other files and newer schemas', async () => {
    const bytes = await encryptBackup(payload, opts());
    await expect(decryptBackup(bytes, 'wrong password', SCHEMA_VERSION)).rejects.toMatchObject({ code: 'password' });
    const tampered = new Uint8Array(bytes);
    const i = Buffer.from(tampered).indexOf(Buffer.from('the horse'));
    tampered[i] = 'T'.charCodeAt(0);
    await expect(decryptBackup(tampered, 'correct horse 1', SCHEMA_VERSION)).rejects.toMatchObject({ code: 'password' });
    expect(() => readBackupHeader(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9]))).toThrow(BackupError);
    const newer = await encryptBackup(payload, opts({ schema: SCHEMA_VERSION + 1 }));
    await expect(decryptBackup(newer, 'correct horse 1', SCHEMA_VERSION)).rejects.toMatchObject({ code: 'newer' });
  });

  it('keeps PBKDF2 rounds within bounds', () => {
    expect(backupRoundsFor(1)).toBe(BACKUP_MAX_ROUNDS);
    expect(backupRoundsFor(100_000)).toBe(BACKUP_MIN_ROUNDS);
  });
});

describe('dump and restore (real DB)', () => {
  async function filled() {
    const db = await freshDb();
    const bank = db
      .insert(schema.accounts)
      .values({ type: 'bank', nickname: 'HDFC', last4: '4821', createdAt: 1 })
      .returning({ id: schema.accounts.id })
      .get().id;
    const food = listCategories(db).find((c) => c.name === 'Food and dining')!;
    db.insert(schema.transactions)
      .values({ kind: 'expense', amount: 45_000, occurredAt: IST(2026, 12, 3), accountId: bank, categoryId: food.id, source: 'manual', createdAt: 5, updatedAt: 5 })
      .run();
    const b = db
      .insert(schema.borrowings)
      .values({ direction: 'borrowed', person: 'Ravi', amount: 100_000, borrowedOn: IST(2026, 11, 1), plan: 'this_month', receivedVia: 'cash' })
      .returning({ id: schema.borrowings.id })
      .get().id;
    db.insert(schema.borrowPayments).values({ borrowingId: b, amount: 40_000, paidOn: IST(2026, 12, 6), method: 'cash' }).run();
    addRole(db, { company: 'Acme', title: 'Dev', startMonth: '2024-01', monthlySalary: 1, note: null, closeCurrentAt: null }, 1);
    addRole(db, { company: 'Acme', title: 'Lead', startMonth: '2026-01', monthlySalary: 2, note: null, closeCurrentAt: '2025-12' }, 2);
    db.insert(schema.pendingSms).values({ receivedAt: 1, sender: 'VK-HDFC', bodyEncrypted: 'secret' }).run();
    setSetting(db, 'theme', 'heritage');
    setSetting(db, 'profile_name', 'Asha');
    setSetting(db, 'lock_fails', 3);
    setSetting(db, 'export_dir_uri', 'content://old');
    return db;
  }

  it('dumps user data but no SMS bodies or device-only settings', async () => {
    const db = await filled();
    const d = dumpAll(db);
    expect(d.tables.transactions).toHaveLength(1);
    expect(d.tables.roles).toHaveLength(2);
    expect(JSON.stringify(d)).not.toContain('secret');
    expect(d.settings.theme).toBe('heritage');
    expect(d.settings.lock_fails).toBeUndefined();
    expect(d.settings.export_dir_uri).toBeUndefined();
  });

  it('restores into another phone, keeps its device settings and the role triggers', async () => {
    const src = await filled();
    const bytes = await encryptBackup(dumpAll(src), {
      password: 'pass word 99',
      hint: '',
      rounds: 1_000,
      createdAt: NOW,
      appVersion: '1',
      schema: SCHEMA_VERSION,
      randomBytes: (n) => new Uint8Array(randomBytes(n)),
    });
    const dst = await freshDb();
    setSetting(dst, 'export_dir_uri', 'content://new-phone');
    dst.insert(schema.pendingSms).values({ receivedAt: 1, sender: 'X', bodyEncrypted: 'old' }).run();
    const { payload } = await decryptBackup(bytes, 'pass word 99', SCHEMA_VERSION);
    restoreAll(dst, payload);

    const s = getSettings(dst);
    expect(s.theme).toBe('heritage');
    expect(s.profile_name).toBe('Asha');
    expect(s.onboarded).toBe(true);
    expect(s.export_dir_uri).toBe('content://new-phone');
    expect(s.lock_fails).toBe(0);
    expect(loadRows(dst, { start: 0, end: IST(2027, 1, 1) })[0]!.amount).toBe(45_000);
    expect(loadSettlements(dst, { start: IST(2026, 12, 1), end: IST(2027, 1, 1) })[0]!.person).toBe('Ravi');
    expect(dst.select().from(schema.pendingSms).all()).toHaveLength(0);
    expect(listRoles(dst)).toHaveLength(2);
    const archived = listRoles(dst).find((r) => r.endMonth !== null)!;
    expect(() => dst.update(schema.roles).set({ title: 'x' }).where(eq(schema.roles.id, archived.id)).run()).toThrow();
    expect(() => dst.delete(schema.roles).run()).toThrow();
  });

  it('changes nothing when a row is bad', async () => {
    const db = await filled();
    const before = dumpAll(db);
    const bad = { ...before, tables: { ...before.tables, transactions: [{ id: 1, kind: 'expense', amount: -5 }] } };
    expect(() => restoreAll(db, bad)).toThrow(BackupError);
    expect(dumpAll(db)).toEqual(before);
  });

  it('finds the first transaction and counts entries since a backup', async () => {
    const db = await filled();
    expect(firstTxTs(db)).toBe(IST(2026, 12, 3));
    expect(txAddedSince(db, null)).toBe(1);
    expect(txAddedSince(db, 6)).toBe(0);
  });
});

describe('Screen 8 UI', () => {
  beforeEach(async () => {
    mockDb = await freshDb();
  });

  it('8A previews the month and masks amounts with the eye', async () => {
    const bank = mockDb
      .insert(schema.accounts)
      .values({ type: 'bank', nickname: 'HDFC', last4: '4821', createdAt: 1 })
      .returning({ id: schema.accounts.id })
      .get().id;
    mockDb
      .insert(schema.transactions)
      .values({ kind: 'expense', amount: 45_000, occurredAt: Date.now() - 60_000, accountId: bank, source: 'manual', createdAt: 1, updatedAt: 1 })
      .run();
    await render(wrap(<Reports />));
    expect(screen.getByTestId('reports-count')).toHaveTextContent('1 txns');
    expect(screen.getByTestId('reports-spent')).toHaveTextContent('−₹450');
    expect(screen.getByTestId('reports-file')).toHaveTextContent(/ThuttuFlow_Statement_.*\.csv/);
    await fireEvent.press(screen.getByTestId(`reports-acc-${bank}`));
    expect(screen.getByTestId('reports-empty')).toHaveTextContent(/No transactions in/);
    await fireEvent.press(screen.getByTestId('reports-all')); // Select all
    await fireEvent.press(screen.getByTestId('reports-all')); // Clear all
    expect(screen.getByText('Select at least one account')).toBeTruthy();
    expect(screen.getByText('No backup yet · make one before you change phones')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('reports-all')); // back to all accounts
    await fireEvent.press(screen.getByTestId('reports-eye'));
    expect(screen.getByTestId('reports-spent')).toHaveTextContent('₹ •••••');
    await fireEvent.press(screen.getByTestId('reports-eye'));
  });

  it('8D shows the before-tracking message for an empty month', async () => {
    setSetting(mockDb, 'activation_ts', Date.now() - 1000);
    mockDb.insert(schema.accounts).values({ type: 'bank', nickname: 'HDFC', last4: '4821', createdAt: 1 }).run();
    await render(wrap(<Reports />));
    expect(screen.getByTestId('reports-empty')).toHaveTextContent(/Thuttu began tracking on/);
  });

  it('8F needs 8+ characters and matching passwords', async () => {
    await render(wrap(<BackupBody onClose={jest.fn()} />));
    await fireEvent.changeText(screen.getByTestId('backup-pw'), 'short');
    expect(screen.getByTestId('backup-strength')).toHaveTextContent('Use at least 8 characters');
    await fireEvent.changeText(screen.getByTestId('backup-pw'), 'Abcdefghij1!');
    expect(screen.getByTestId('backup-strength')).toHaveTextContent('Very strong · 12 characters');
    await fireEvent.changeText(screen.getByTestId('backup-pw2'), 'Abcdefghij1');
    expect(screen.getByTestId('backup-match')).toHaveTextContent('Passwords don’t match');
    await fireEvent.changeText(screen.getByTestId('backup-pw2'), 'Abcdefghij1!');
    expect(screen.getByTestId('backup-match')).toHaveTextContent('Passwords match');
    await fireEvent.changeText(screen.getByTestId('backup-hint'), 'it is Abcdefghij1!');
    expect(screen.getByText('The hint can’t contain the password')).toBeTruthy();
  });

  it('8G restores a picked file, and a wrong password changes nothing', async () => {
    const src = await freshDb();
    setSetting(src, 'profile_name', 'From backup');
    const bytes = await encryptBackup(dumpAll(src), {
      password: 'restore me 1',
      hint: 'me',
      rounds: 1_000,
      createdAt: NOW,
      appVersion: '1',
      schema: SCHEMA_VERSION,
      randomBytes: (n) => new Uint8Array(randomBytes(n)),
    });
    const pick = jest.fn(async () => ({ name: 'ThuttuFlow-backup-10Dec2026.thuttu', size: bytes.length, bytes }));
    const onRestored = jest.fn();
    await render(wrap(<RestoreBody onClose={jest.fn()} onRestored={onRestored} pick={pick} />));
    await fireEvent.press(screen.getByTestId('restore-pick'));
    expect(await screen.findByText('ThuttuFlow-backup-10Dec2026.thuttu')).toBeTruthy();
    expect(screen.getByTestId('restore-hint')).toHaveTextContent('Hint: me');
    await fireEvent.changeText(screen.getByTestId('restore-pw'), 'nope nope');
    await fireEvent.press(screen.getByTestId('restore-agree'));
    await fireEvent.press(screen.getByTestId('restore-go'));
    expect(await screen.findByText('Wrong password, or the file is damaged.')).toBeTruthy();
    expect(getSettings(mockDb).profile_name).toBe('');
    await fireEvent.changeText(screen.getByTestId('restore-pw'), 'restore me 1');
    await fireEvent.press(screen.getByTestId('restore-go'));
    await screen.findByTestId('restore-form');
    await new Promise((r) => setTimeout(r, 200));
    expect(onRestored).toHaveBeenCalled();
    expect(getSettings(mockDb).profile_name).toBe('From backup');
  });

  it('8G refuses a file that is not a backup', async () => {
    const pick = jest.fn(async () => ({ name: 'photo.jpg', size: 9, bytes: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9]) }));
    await render(wrap(<RestoreBody onClose={jest.fn()} onRestored={jest.fn()} pick={pick} />));
    await fireEvent.press(screen.getByTestId('restore-pick'));
    expect(await screen.findByText('This isn’t a Thuttu Flow backup file.')).toBeTruthy();
  });
});
