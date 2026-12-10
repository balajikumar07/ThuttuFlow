/**
 * Home figures (brief §7). Pure functions over ledger rows.
 * 1. Spent = expense rows (bank + card + cash). Card bills never count.
 * 2. Income = income rows; "extra" is the part whose category is an extra-money source.
 * 3. Net = Income − Spent. 4. Transfers are excluded everywhere.
 * 5. Borrowed money never touches Income or Spent.
 */
import type { CategorySpend } from './insights';
import type { LedgerRow } from './ledger';
import type { Paise } from './money';

export interface MonthSummary {
  income: Paise;
  spent: Paise;
  extra: Paise;
  net: number;
}

export function monthSummary(rows: readonly LedgerRow[]): MonthSummary {
  let income = 0;
  let spent = 0;
  let extra = 0;
  for (const r of rows) {
    if (r.kind === 'expense') spent += r.amount;
    else if (r.kind === 'income') {
      income += r.amount;
      if (r.category?.kind === 'extra') extra += r.amount;
    }
  }
  return { income, spent, extra, net: income - spent };
}

export type SpendScope = 'all' | 'bank' | 'card';

export interface CategorySlice extends CategorySpend {
  icon: string;
  colorSlot: number;
}

/** Expense by category, biggest first. Bank / Credit card scopes leave cash out. */
export function spendByCategory(rows: readonly LedgerRow[], scope: SpendScope): CategorySlice[] {
  const map = new Map<number, CategorySlice>();
  for (const r of rows) {
    if (r.kind !== 'expense') continue;
    if (scope !== 'all' && r.account?.type !== scope) continue;
    const c = r.category;
    const id = c?.id ?? -1;
    const cur = map.get(id) ?? {
      categoryId: id,
      name: c?.name ?? 'Uncategorized',
      icon: c?.icon ?? 'help',
      colorSlot: c?.colorSlot ?? 6,
      paise: 0,
    };
    cur.paise += r.amount;
    map.set(id, cur);
  }
  return [...map.values()].sort((a, b) => b.paise - a.paise);
}

/** Card expenses inside [start, end): the unbilled spend of the current cycle. */
export function cardUnbilled(
  rows: readonly LedgerRow[],
  cardId: number,
  start: number,
  end: number,
): Paise {
  return rows.reduce(
    (s, r) =>
      r.kind === 'expense' &&
      r.account?.id === cardId &&
      r.occurredAt >= start &&
      r.occurredAt < end
        ? s + r.amount
        : s,
    0,
  );
}

/** Bank card on Home: In = income into it, Out = expenses from it, this month. */
export function bankFlow(rows: readonly LedgerRow[], accountId: number): { in: Paise; out: Paise } {
  let inP = 0;
  let out = 0;
  for (const r of rows) {
    if (r.account?.id !== accountId) continue;
    if (r.kind === 'income') inP += r.amount;
    else if (r.kind === 'expense') out += r.amount;
  }
  return { in: inP, out };
}

/** Utilisation 0–1 (can exceed 1 when over the limit). 0 when there is no limit. */
export function utilisation(unbilled: Paise, limit: Paise | null): number {
  return limit && limit > 0 ? unbilled / limit : 0;
}

export interface Borrowing {
  amount: Paise;
  paid: Paise;
  dueDate: number | null;
}

/** Borrowed due: total still unpaid, and the part due by the end of this month. */
export function borrowedDue(
  list: readonly Borrowing[],
  monthEnd: number,
): { total: Paise; dueThisMonth: Paise } {
  let total = 0;
  let dueThisMonth = 0;
  for (const b of list) {
    const left = Math.max(0, b.amount - b.paid);
    total += left;
    if (b.dueDate !== null && b.dueDate < monthEnd) dueThisMonth += left;
  }
  return { total, dueThisMonth };
}
