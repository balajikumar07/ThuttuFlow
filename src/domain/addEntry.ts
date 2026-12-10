/**
 * Add entry (Screen 4) validation. Pure: turns the sheet's draft into exactly what to save.
 * - Expense / Extra money: income and spend.
 * - Transfer: self-transfer or card bill, never spending.
 * - Borrowed: goes to `borrowings`, never income or spending.
 */
import { addMonthsYM, clampDay, daysInMonth, istParts, istStartOfDay } from './dates';
import type { AccountRef } from './ledger';
import { parseAmountInput, type AmountError, type Paise } from './money';

export type AddTab = 'exp' | 'inc' | 'xfer' | 'bor';
export type BorrowPlan = 'this_month' | 'next_month' | 'custom';

export interface AddDraft {
  tab: AddTab;
  amount: string;
  occurredAt: number;
  note: string;
  /** Expense category. */
  categoryId: number | null;
  /** Expense "Paid via" / Extra "Received into". */
  accountId: number | null;
  /** Extra-money source (category of kind extra). */
  sourceId: number | null;
  xferType: 'self' | 'bill';
  fromId: number | null;
  toId: number | null;
  lender: string;
  plan: BorrowPlan;
  /** For plan = custom: day of month 1–31. */
  dueDay: number | null;
  /** Extra into bank: link to a matching bank credit SMS instead of adding a new income. */
  matchSms: boolean;
}

export type AddError =
  | AmountError
  | 'category'
  | 'source'
  | 'account'
  | 'from'
  | 'to'
  | 'same'
  | 'billNeedsCard'
  | 'lender'
  | 'dueDay';

export type AddPlan =
  | {
      table: 'transactions';
      kind: 'expense' | 'income' | 'transfer';
      subtype: 'card_bill' | 'self_transfer' | null;
      amount: Paise;
      occurredAt: number;
      accountId: number | null;
      toAccountId: number | null;
      categoryId: number | null;
      note: string | null;
      mode: string | null;
    }
  | {
      table: 'borrowings';
      person: string;
      amount: Paise;
      borrowedOn: number;
      dueDate: number;
      plan: BorrowPlan;
      note: string | null;
    };

export const LENDER_MAX = 40;
export const NOTE_MAX = 140;

/** Due date for a borrowing: end of this month, end of next month, or a picked day. */
export function borrowDueDate(plan: BorrowPlan, dueDay: number | null, now: number): number {
  const t = istParts(now);
  if (plan === 'custom' && dueDay) {
    const here = clampDay(t.y, t.m, dueDay);
    if (here.d >= t.d) return istStartOfDay(here.y, here.m, here.d);
    const nm = addMonthsYM(t.y, t.m, 1);
    const next = clampDay(nm.y, nm.m, dueDay);
    return istStartOfDay(next.y, next.m, next.d);
  }
  const ym = plan === 'next_month' ? addMonthsYM(t.y, t.m, 1) : { y: t.y, m: t.m };
  return istStartOfDay(ym.y, ym.m, daysInMonth(ym.y, ym.m));
}

function modeFor(a: AccountRef | undefined): string | null {
  if (!a) return null;
  return a.type === 'cash' ? 'Cash' : a.type === 'card' ? 'Credit card' : 'Bank';
}

export function planAdd(
  d: AddDraft,
  accounts: readonly AccountRef[],
  now: number,
): { ok: true; plan: AddPlan } | { ok: false; error: AddError } {
  const amt = parseAmountInput(d.amount);
  if (!amt.ok) return { ok: false, error: amt.error };
  const note = d.note.trim().slice(0, NOTE_MAX) || null;
  const find = (id: number | null) => accounts.find((a) => a.id === id);

  switch (d.tab) {
    case 'exp': {
      if (d.categoryId === null) return { ok: false, error: 'category' };
      const acc = find(d.accountId);
      if (!acc) return { ok: false, error: 'account' };
      return {
        ok: true,
        plan: {
          table: 'transactions',
          kind: 'expense',
          subtype: null,
          amount: amt.paise,
          occurredAt: d.occurredAt,
          accountId: acc.id,
          toAccountId: null,
          categoryId: d.categoryId,
          note,
          mode: modeFor(acc),
        },
      };
    }
    case 'inc': {
      if (d.sourceId === null) return { ok: false, error: 'source' };
      const acc = find(d.accountId);
      if (!acc || acc.type === 'card') return { ok: false, error: 'account' };
      return {
        ok: true,
        plan: {
          table: 'transactions',
          kind: 'income',
          subtype: null,
          amount: amt.paise,
          occurredAt: d.occurredAt,
          accountId: acc.id,
          toAccountId: null,
          categoryId: d.sourceId,
          note,
          mode: modeFor(acc),
        },
      };
    }
    case 'xfer': {
      const from = find(d.fromId);
      const to = find(d.toId);
      if (!from) return { ok: false, error: 'from' };
      if (!to) return { ok: false, error: 'to' };
      if (from.id === to.id) return { ok: false, error: 'same' };
      if (d.xferType === 'bill' && to.type !== 'card') return { ok: false, error: 'billNeedsCard' };
      return {
        ok: true,
        plan: {
          table: 'transactions',
          kind: 'transfer',
          subtype: d.xferType === 'bill' ? 'card_bill' : 'self_transfer',
          amount: amt.paise,
          occurredAt: d.occurredAt,
          accountId: from.id,
          toAccountId: to.id,
          categoryId: null,
          note,
          mode: d.xferType === 'bill' ? 'Card bill' : 'Transfer',
        },
      };
    }
    case 'bor': {
      const person = d.lender.trim().slice(0, LENDER_MAX);
      if (!person) return { ok: false, error: 'lender' };
      if (d.plan === 'custom' && !d.dueDay) return { ok: false, error: 'dueDay' };
      return {
        ok: true,
        plan: {
          table: 'borrowings',
          person,
          amount: amt.paise,
          borrowedOn: d.occurredAt,
          dueDate: borrowDueDate(d.plan, d.dueDay, now),
          plan: d.plan,
          note,
        },
      };
    }
  }
}

/** Orders expense categories: most used first, then the seed order. */
export function orderByUsage<T extends { id: number }>(
  list: readonly T[],
  usage: ReadonlyMap<number, number>,
): T[] {
  return list
    .map((c, i) => ({ c, i, n: usage.get(c.id) ?? 0 }))
    .sort((a, b) => b.n - a.n || a.i - b.i)
    .map((x) => x.c);
}

/** First merchant rule whose keyword appears in the text (case-insensitive). */
export function matchRule(
  text: string,
  rules: readonly { keyword: string; categoryId: number }[],
): number | null {
  const t = text.trim().toLowerCase();
  if (!t) return null;
  const hit = rules.find((r) => r.keyword && t.includes(r.keyword.toLowerCase()));
  return hit ? hit.categoryId : null;
}

/**
 * Date choices for a manual entry: today and the 6 days before, each at the current time of
 * day (IST), so entries keep a sensible order. `offset` 0 = today.
 */
export function entryDays(now: number, n = 7): { offset: number; at: number }[] {
  const t = istParts(now);
  const sinceMidnight = now - istStartOfDay(t.y, t.m, t.d);
  return Array.from({ length: n }, (_, i) => ({
    offset: i,
    at: istStartOfDay(t.y, t.m, t.d - i) + sinceMidnight,
  }));
}

/** Expense defaults: the top `n - 1` by usage, then a "More" cell (design: 7 + More). */
export const TOP_CATEGORIES = 7;
