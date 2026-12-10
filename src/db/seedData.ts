/**
 * First-install seed (brief §4, owner decisions in docs/DECISIONS.md).
 * Names follow DECISIONS.md ("Food and dining", not "Food & dining").
 * Personal sources (Appa, Amma…) are never seeded: the user adds them.
 */
import type { IconName } from '@/components/iconNames';

export interface SeedCategory {
  kind: 'expense' | 'extra' | 'system';
  name: string;
  icon: IconName;
  colorSlot: number;
  systemCode?: string;
}

export const EXPENSE_CATEGORIES: readonly SeedCategory[] = [
  { kind: 'expense', name: 'Food and dining', icon: 'food', colorSlot: 0 },
  { kind: 'expense', name: 'Groceries', icon: 'cart', colorSlot: 4 },
  { kind: 'expense', name: 'Fuel and commute', icon: 'fuel', colorSlot: 2 },
  { kind: 'expense', name: 'Travel', icon: 'plane', colorSlot: 4 },
  { kind: 'expense', name: 'Bills and utilities', icon: 'bolt', colorSlot: 1 },
  { kind: 'expense', name: 'Rent', icon: 'home', colorSlot: 3 },
  { kind: 'expense', name: 'Shopping', icon: 'shop', colorSlot: 3 },
  { kind: 'expense', name: 'Health and gym', icon: 'heart', colorSlot: 5 },
  { kind: 'expense', name: 'Entertainment', icon: 'film', colorSlot: 6 },
  { kind: 'expense', name: 'Personal', icon: 'user', colorSlot: 5 },
  { kind: 'expense', name: 'Other', icon: 'more', colorSlot: 6 },
];

export const EXTRA_SOURCES: readonly SeedCategory[] = [
  { kind: 'extra', name: 'Freelance', icon: 'briefcase', colorSlot: 0 },
  { kind: 'extra', name: 'Bonus', icon: 'spark', colorSlot: 1 },
  { kind: 'extra', name: 'Gift', icon: 'gift', colorSlot: 5 },
  { kind: 'extra', name: 'Refund / cashback', icon: 'refund', colorSlot: 2, systemCode: 'refund' },
  { kind: 'extra', name: 'Interest', icon: 'percent', colorSlot: 3 },
  { kind: 'extra', name: 'Other', icon: 'more', colorSlot: 6 },
];

export const SYSTEM_CATEGORIES: readonly SeedCategory[] = [
  { kind: 'system', name: 'Salary', icon: 'wallet', colorSlot: 0, systemCode: 'salary' },
  { kind: 'system', name: 'Transfer', icon: 'swap', colorSlot: 6, systemCode: 'transfer' },
  { kind: 'system', name: 'Card bill', icon: 'card', colorSlot: 6, systemCode: 'card_bill' },
  {
    kind: 'system',
    name: 'Debt repayment',
    icon: 'hour',
    colorSlot: 6,
    systemCode: 'debt_repayment',
  },
  {
    kind: 'system',
    name: 'Uncategorized',
    icon: 'help',
    colorSlot: 6,
    systemCode: 'uncategorized',
  },
];

export const SEED_CATEGORIES: readonly SeedCategory[] = [
  ...EXPENSE_CATEGORIES,
  ...EXTRA_SOURCES,
  ...SYSTEM_CATEGORIES,
];

export const CASH_ACCOUNT_NAME = 'Cash in hand';
