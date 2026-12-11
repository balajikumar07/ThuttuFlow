/**
 * Screen 7: career rules and the append-only timeline, merchant rules, ignored senders,
 * the categories manager (real DB), and the 7H / 7I / 7J / 7K pages.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/expo-sqlite';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { CategoryBody } from '@/components/profile/CategorySheet';
import { ToastProvider } from '@/components/Toast';
import type { AppDb } from '@/db/client';
import migrations from '@/db/migrations/migrations';
import { listCategories, loadRows, saveMerchantRule } from '@/db/queries/ledger';
import {
  addIgnored,
  addRole,
  archiveCategory,
  archivedCategoryCount,
  cleanRuleKeyword,
  cleanSender,
  deleteIgnored,
  deleteRule,
  listIgnored,
  listManagedCategories,
  listRoles,
  listRules,
  looksLikeSender,
  moveCategory,
  saveCategory,
} from '@/db/queries/profile';
import * as schema from '@/db/schema';
import { seedIfNeeded } from '@/db/seed';
import {
  cleanName,
  durationLabel,
  monogram,
  pctChange,
  roleMonths,
  salaryGrowth,
  sortRoles,
  startMonthOptions,
  totalExperience,
  validateRole,
  type Role,
  type RoleForm,
} from '@/domain/career';
import { istStartOfDay } from '@/domain/dates';
import { buildTheme, ThemeProvider } from '@/theme';

import Categories from '../app/(tabs)/categories';
import Ignored from '../app/(tabs)/ignored';
import Rules, { RuleBody } from '../app/(tabs)/rules';
import { createTestSqlite } from './helpers/nodeExpoSqlite';

let mockDb: AppDb;
jest.mock('@/db/DbProvider', () => ({
  useDb: () => ({ db: mockDb, sqlite: {}, mode: 'dev-plain' }),
  useDbRestart: () => jest.fn(),
}));
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), replace: jest.fn(), push: jest.fn(), back: jest.fn() },
}));

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 780 },
  insets: { top: 24, left: 0, right: 0, bottom: 16 },
};
const wrap = (ui: ReactNode) => (
  <SafeAreaProvider initialMetrics={metrics}>
    <ThemeProvider override={buildTheme('ocean', 'day')}>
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

const role = (p: Partial<Role>): Role => ({
  id: 1,
  company: 'Acme',
  title: 'Engineer',
  startMonth: '2024-01',
  endMonth: null,
  monthlySalary: 100_000_00,
  note: null,
  ...p,
});

const form = (p: Partial<RoleForm>): RoleForm => ({
  kind: 'promo',
  company: 'Acme',
  title: 'Senior Engineer',
  salary: '120000',
  startMonth: '2026-06',
  note: '',
  ...p,
});

describe('career rules', () => {
  it('labels durations in years and months', () => {
    expect(durationLabel(14)).toBe('1 yr 2 mos');
    expect(durationLabel(24)).toBe('2 yrs');
    expect(durationLabel(9)).toBe('9 mos');
    expect(durationLabel(1)).toBe('1 mo');
    expect(durationLabel(0)).toBe('0 mos');
  });

  it('counts months inclusively and sums experience', () => {
    expect(roleMonths({ startMonth: '2026-01', endMonth: '2026-12' }, '2026-12')).toBe(12);
    expect(roleMonths({ startMonth: '2026-11', endMonth: null }, '2026-12')).toBe(2);
    const roles = [
      role({ id: 1, startMonth: '2024-01', endMonth: '2024-12' }),
      role({ id: 2, startMonth: '2025-01', endMonth: null }),
    ];
    expect(totalExperience(roles, '2026-12')).toBe(36);
  });

  it('sorts current first and measures salary growth from the first role', () => {
    const roles = [
      role({ id: 1, startMonth: '2023-01', endMonth: '2024-12', monthlySalary: 50_000_00 }),
      role({ id: 2, startMonth: '2025-01', endMonth: null, monthlySalary: 75_000_00 }),
    ];
    expect(sortRoles(roles).map((r) => r.id)).toEqual([2, 1]);
    expect(salaryGrowth(roles)).toEqual({ pct: 50, since: '2023-01' });
    expect(salaryGrowth([roles[0]!])).toBeNull();
    expect(pctChange(0, 100)).toBeNull();
  });

  it('validates a new role against the current one', () => {
    const cur = role({ startMonth: '2025-01' });
    const ok = validateRole(form({}), cur, '2026-12');
    expect(ok.ok && ok.value.closeCurrentAt).toBe('2026-05');
    expect(ok.ok && ok.value.monthlySalary).toBe(120_000_00);

    const bad = validateRole(form({ company: ' ', title: '', salary: '0', startMonth: '2027-01' }), cur, '2026-12');
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.errors.company).toBe('company');
      expect(bad.errors.title).toBe('title');
      expect(bad.errors.salary).toBe('zero');
      expect(bad.errors.start).toBe('future');
    }
    const before = validateRole(form({ startMonth: '2025-01' }), cur, '2026-12');
    expect(!before.ok && before.errors.start).toBe('startBefore');
    const first = validateRole(form({ startMonth: '2020-01' }), null, '2026-12');
    expect(first.ok && first.value.closeCurrentAt).toBeNull();
  });

  it('offers past months only and builds a monogram', () => {
    const opts = startMonthOptions('2026-12', 3);
    expect(opts).toEqual(['2026-12', '2026-11', '2026-10']);
    expect(monogram('Balaji Kumar')).toBe('BK');
    expect(monogram('')).toBe('');
    expect(cleanName('  Asha   R  ')).toBe('Asha R');
  });
});

describe('career timeline (append-only DB)', () => {
  beforeEach(async () => {
    mockDb = await freshDb();
  });

  it('closes the current role and adds the new one in one step', () => {
    const v1 = validateRole(form({ startMonth: '2024-01', salary: '50000' }), null, '2026-12');
    if (!v1.ok) throw new Error('v1');
    addRole(mockDb, v1.value, 1);
    const cur = listRoles(mockDb)[0]!;
    const v2 = validateRole(form({ startMonth: '2026-04' }), cur, '2026-12');
    if (!v2.ok) throw new Error('v2');
    addRole(mockDb, v2.value, 2);
    const roles = sortRoles(listRoles(mockDb));
    expect(roles).toHaveLength(2);
    expect(roles[0]!.endMonth).toBeNull();
    expect(roles[1]!.endMonth).toBe('2026-03');
  });

  it('refuses edits to archived roles and any delete', () => {
    const v1 = validateRole(form({ startMonth: '2024-01' }), null, '2026-12');
    if (!v1.ok) throw new Error('v1');
    addRole(mockDb, v1.value, 1);
    const v2 = validateRole(form({ startMonth: '2026-04' }), listRoles(mockDb)[0]!, '2026-12');
    if (!v2.ok) throw new Error('v2');
    addRole(mockDb, v2.value, 2);
    const archived = listRoles(mockDb).find((r) => r.endMonth !== null)!;
    expect(() =>
      mockDb.update(schema.roles).set({ title: 'Hacked' }).where(eq(schema.roles.id, archived.id)).run(),
    ).toThrow();
    expect(() => mockDb.delete(schema.roles).run()).toThrow();
  });
});

describe('7H merchant rules', () => {
  beforeEach(async () => {
    mockDb = await freshDb();
  });

  it('cleans keywords, lists rules with usage and deletes them', () => {
    expect(cleanRuleKeyword('  swiggy*  ')).toBe(cleanRuleKeyword('swiggy*'));
    const food = listCategories(mockDb).find((c) => c.name === 'Food and dining')!;
    saveMerchantRule(mockDb, 'SWIGGY', food.id, 1);
    mockDb
      .insert(schema.transactions)
      .values({
        kind: 'expense',
        amount: 25_000,
        occurredAt: 5,
        merchant: 'Swiggy order',
        categoryId: food.id,
        source: 'manual',
        createdAt: 1,
        updatedAt: 1,
      })
      .run();
    const rules = listRules(mockDb);
    expect(rules).toHaveLength(1);
    expect(rules[0]!.category).toBe('Food and dining');
    expect(rules[0]!.uses).toBe(1);
    deleteRule(mockDb, rules[0]!.id);
    expect(listRules(mockDb)).toHaveLength(0);
  });

  it('adds a rule from the sheet and shows it on the page', async () => {
    const onClose = jest.fn();
    await render(wrap(<RuleBody onClose={onClose} />));
    await fireEvent.press(screen.getByTestId('rule-save'));
    expect(screen.getByText(/keyword/i)).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('rule-keyword'), 'zomato');
    const food = listCategories(mockDb).find((c) => c.name === 'Food and dining')!;
    await fireEvent.press(screen.getByTestId(`rule-cat-${food.id}`));
    await fireEvent.press(screen.getByTestId('rule-save'));
    expect(onClose).toHaveBeenCalled();
    expect(listRules(mockDb).map((r) => r.keyword.toUpperCase())).toEqual(['ZOMATO']);

    await render(wrap(<Rules />));
    expect(screen.getByText('ZOMATO')).toBeTruthy();
    await fireEvent.press(screen.getByTestId(`rule-del-${listRules(mockDb)[0]!.id}`));
    expect(listRules(mockDb)).toHaveLength(0);
  });
});

describe('7I ignored senders and spam', () => {
  beforeEach(async () => {
    mockDb = await freshDb();
  });

  it('tells senders from keywords and refuses duplicates', () => {
    expect(looksLikeSender('VK-PAYTMB')).toBe(true);
    expect(looksLikeSender('HDFCBK')).toBe(true);
    expect(looksLikeSender('cashback offer')).toBe(false);
    expect(cleanSender('vm-airtel!')).toBe('VM-AIRTEL');
    expect(addIgnored(mockDb, 'sender', 'vm-airtel')).toBe(true);
    expect(addIgnored(mockDb, 'sender', 'VM-AIRTEL')).toBe(false);
    expect(addIgnored(mockDb, 'keyword', '  Lottery  ')).toBe(true);
    expect(addIgnored(mockDb, 'keyword', 'x')).toBe(false);
    const rows = listIgnored(mockDb);
    expect(rows.map((r) => [r.type, r.pattern])).toEqual([
      ['sender', 'VM-AIRTEL'],
      ['keyword', 'lottery'],
    ]);
    deleteIgnored(mockDb, rows[0]!.id);
    expect(listIgnored(mockDb)).toHaveLength(1);
  });

  it('adds from the page into the right list', async () => {
    await render(wrap(<Ignored />));
    await fireEvent.changeText(screen.getByTestId('ignored-input'), 'JM-LOANIN');
    await fireEvent.press(screen.getByTestId('ignored-add'));
    await fireEvent.changeText(screen.getByTestId('ignored-input'), 'pre-approved');
    await fireEvent.press(screen.getByTestId('ignored-add'));
    expect(await screen.findByText('JM-LOANIN')).toBeTruthy();
    expect(screen.getByText('pre-approved')).toBeTruthy();
    expect(screen.getByText('Ignored senders · 1')).toBeTruthy();
    expect(screen.getByText('Spam keywords · 1')).toBeTruthy();
  });
});

describe('7J / 7K categories', () => {
  beforeEach(async () => {
    mockDb = await freshDb();
  });

  it('adds, renames, refuses duplicates and reorders', () => {
    const r = saveCategory(mockDb, null, { kind: 'expense', name: ' Café  and snacks ', icon: 'coffee', colorSlot: 2 });
    expect(r.ok).toBe(true);
    const list = listManagedCategories(mockDb, 'expense');
    expect(list[list.length - 1]!.name).toBe('Café and snacks');
    expect(saveCategory(mockDb, null, { kind: 'expense', name: 'café AND snacks', icon: 'coffee', colorSlot: 2 })).toEqual({
      ok: false,
      error: 'duplicate',
    });
    expect(saveCategory(mockDb, null, { kind: 'expense', name: '  ', icon: 'coffee', colorSlot: 2 })).toEqual({
      ok: false,
      error: 'name',
    });
    const [a, b] = listManagedCategories(mockDb, 'expense');
    moveCategory(mockDb, b!.id, -1);
    const after = listManagedCategories(mockDb, 'expense');
    expect(after[0]!.id).toBe(b!.id);
    expect(after[1]!.id).toBe(a!.id);
    // The first one can't move further up.
    moveCategory(mockDb, b!.id, -1);
    expect(listManagedCategories(mockDb, 'expense')[0]!.id).toBe(b!.id);
  });

  it('archives a category but keeps it on old transactions; system ones stay', () => {
    const food = listManagedCategories(mockDb, 'expense').find((c) => c.name === 'Food and dining')!;
    mockDb
      .insert(schema.transactions)
      .values({
        kind: 'expense',
        amount: 10_000,
        occurredAt: istStartOfDay(2026, 12, 2),
        categoryId: food.id,
        source: 'manual',
        createdAt: 1,
        updatedAt: 1,
      })
      .run();
    archiveCategory(mockDb, food.id, 9);
    expect(listManagedCategories(mockDb, 'expense').some((c) => c.id === food.id)).toBe(false);
    expect(archivedCategoryCount(mockDb, 'expense')).toBe(1);
    const rows = loadRows(mockDb, { start: 0, end: istStartOfDay(2027, 1, 1) });
    expect(rows[0]!.category?.name).toBe('Food and dining');

    const refund = listManagedCategories(mockDb, 'extra').find((c) => c.name === 'Refund / cashback')!;
    expect(refund.locked).toBe(true);
    archiveCategory(mockDb, refund.id, 9);
    expect(listManagedCategories(mockDb, 'extra').some((c) => c.id === refund.id)).toBe(true);
  });

  it('saves a new category from the sheet and shows the duplicate error', async () => {
    const onClose = jest.fn();
    await render(wrap(<CategoryBody editing={null} kind="expense" onClose={onClose} />));
    await fireEvent.changeText(screen.getByTestId('cat-name'), 'Groceries');
    await fireEvent.press(screen.getByTestId('cat-save'));
    expect(screen.getByText('A category with this name already exists')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('cat-name'), 'Pets');
    await fireEvent.press(screen.getByTestId('cat-icon-heart'));
    await fireEvent.press(screen.getByTestId('cat-colour-4'));
    await fireEvent.press(screen.getByTestId('cat-save'));
    expect(onClose).toHaveBeenCalled();
    const pets = listManagedCategories(mockDb, 'expense').find((c) => c.name === 'Pets')!;
    expect(pets.icon).toBe('heart');
    expect(pets.colorSlot).toBe(4);
  });

  it('moves a category down from the manager page', async () => {
    await render(wrap(<Categories />));
    const [a, b] = listManagedCategories(mockDb, 'expense');
    await fireEvent.press(screen.getByTestId(`cat-down-${a!.id}`));
    const after = listManagedCategories(mockDb, 'expense');
    expect(after[0]!.id).toBe(b!.id);
    expect(Number(mockDb.get<{ n: number }>(sql`select count(*) as n from categories`).n)).toBeGreaterThan(0);
  });
});
