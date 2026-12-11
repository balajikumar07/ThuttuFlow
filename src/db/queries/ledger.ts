/**
 * Ledger, Home and Add-entry queries (Screens 2, 3, 4). Sync Drizzle calls.
 * Accounts and categories are small, so rows are joined in JS from two lookups.
 */
import { and, asc, eq, gte, isNull, lt, sql } from 'drizzle-orm';

import type { AddPlan } from '@/domain/addEntry';
import type { Range } from '@/domain/dates';
import type { AccountRef, CategoryRef, LedgerRow } from '@/domain/ledger';

import type { AppDb } from '../client';
import {
  accounts,
  borrowings,
  categories,
  merchantRules,
  transactions,
} from '../schema';

/**
 * Total paid back on a borrowing. Plain SQL with explicit table names: Drizzle prints columns
 * without the table in a one-table select, and an unqualified "id" would mean borrow_payments.id.
 */
const PAID_SUM = sql<number>`coalesce((select sum(bp.amount) from borrow_payments bp where bp.borrowing_id = "borrowings"."id"), 0)`;

export function listAccounts(db: AppDb): (AccountRef & {
  bankName: string | null;
  creditLimit: number | null;
  statementDay: number | null;
  dueDay: number | null;
  smsKeyword: string | null;
  smsTracking: boolean;
})[] {
  return db
    .select({
      id: accounts.id,
      type: accounts.type,
      nickname: accounts.nickname,
      last4: accounts.last4,
      bankName: accounts.bankName,
      creditLimit: accounts.creditLimit,
      statementDay: accounts.statementDay,
      dueDay: accounts.dueDay,
      smsKeyword: accounts.smsKeyword,
      smsTracking: accounts.smsTracking,
    })
    .from(accounts)
    .where(isNull(accounts.archivedAt))
    .orderBy(asc(accounts.id))
    .all();
}

export function listCategories(db: AppDb): CategoryRef[] {
  return db
    .select({
      id: categories.id,
      kind: categories.kind,
      name: categories.name,
      icon: categories.icon,
      colorSlot: categories.colorSlot,
      systemCode: categories.systemCode,
    })
    .from(categories)
    .where(isNull(categories.archivedAt))
    .orderBy(asc(categories.sort), asc(categories.id))
    .all();
}

/** Every live (not deleted) transaction in [start, end), joined with account and category. */
export function loadRows(db: AppDb, range: Range): LedgerRow[] {
  const accs = new Map<number, AccountRef>(
    db
      .select({
        id: accounts.id,
        type: accounts.type,
        nickname: accounts.nickname,
        last4: accounts.last4,
      })
      .from(accounts)
      .all()
      .map((a) => [a.id, a]),
  );
  // All categories, archived too: archived categories keep their history (7K).
  const cats = new Map<number, CategoryRef>(
    db
      .select({
        id: categories.id,
        kind: categories.kind,
        name: categories.name,
        icon: categories.icon,
        colorSlot: categories.colorSlot,
        systemCode: categories.systemCode,
      })
      .from(categories)
      .all()
      .map((c) => [c.id, c]),
  );
  const rows = db
    .select()
    .from(transactions)
    .where(
      and(
        isNull(transactions.deletedAt),
        gte(transactions.occurredAt, range.start),
        lt(transactions.occurredAt, range.end),
      ),
    )
    .orderBy(asc(transactions.occurredAt), asc(transactions.id))
    .all();
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    subtype: r.subtype ?? null,
    amount: r.amount,
    occurredAt: r.occurredAt,
    merchant: r.merchant,
    note: r.note,
    mode: r.mode,
    upiApp: r.upiApp,
    source: r.source,
    ref: r.ref,
    needsReview: r.needsReview,
    account: r.accountId !== null ? (accs.get(r.accountId) ?? null) : null,
    toAccount: r.toAccountId !== null ? (accs.get(r.toAccountId) ?? null) : null,
    category: r.categoryId !== null ? (cats.get(r.categoryId) ?? null) : null,
  }));
}

/** How often each category was used (all time), for "most used" ordering. */
export function categoryUsage(db: AppDb): Map<number, number> {
  const rows = db
    .select({ id: transactions.categoryId, n: sql<number>`count(*)` })
    .from(transactions)
    .where(isNull(transactions.deletedAt))
    .groupBy(transactions.categoryId)
    .all();
  return new Map(rows.filter((r) => r.id !== null).map((r) => [r.id as number, Number(r.n)]));
}

/** Saves a planned Add entry. Returns the new row id. */
export function saveAdd(db: AppDb, plan: AddPlan, now: number): number {
  if (plan.table === 'borrowings') {
    const r = db
      .insert(borrowings)
      .values({
        direction: 'borrowed',
        person: plan.person,
        amount: plan.amount,
        borrowedOn: plan.borrowedOn,
        dueDate: plan.dueDate,
        plan: plan.plan,
        receivedVia: 'cash',
        note: plan.note,
        status: 'active',
      })
      .returning({ id: borrowings.id })
      .get();
    return r.id;
  }
  const r = db
    .insert(transactions)
    .values({
      kind: plan.kind,
      subtype: plan.subtype,
      amount: plan.amount,
      occurredAt: plan.occurredAt,
      accountId: plan.accountId,
      toAccountId: plan.toAccountId,
      categoryId: plan.categoryId,
      note: plan.note,
      mode: plan.mode,
      source: 'manual',
      needsReview: false,
      createdAt: now,
      updatedAt: now,
    })
    .returning({ id: transactions.id })
    .get();
  return r.id;
}

/**
 * A bank credit SMS that probably is the same money as a manual Extra entry: same account,
 * same amount, within ±1 day, still an income without an extra source.
 */
export function findSmsMatch(
  db: AppDb,
  accountId: number,
  amount: number,
  at: number,
): { id: number; occurredAt: number } | null {
  const day = 86_400_000;
  const r = db
    .select({ id: transactions.id, occurredAt: transactions.occurredAt })
    .from(transactions)
    .where(
      and(
        isNull(transactions.deletedAt),
        eq(transactions.kind, 'income'),
        eq(transactions.source, 'sms'),
        eq(transactions.accountId, accountId),
        eq(transactions.amount, amount),
        gte(transactions.occurredAt, at - day),
        lt(transactions.occurredAt, at + day),
      ),
    )
    .get();
  return r ?? null;
}

/** Turns a matched bank credit into the Extra entry (no second row, no double count). */
export function linkExtraToSms(
  db: AppDb,
  txId: number,
  sourceId: number,
  note: string | null,
  now: number,
): void {
  db.update(transactions)
    .set({ categoryId: sourceId, note, needsReview: false, updatedAt: now })
    .where(eq(transactions.id, txId))
    .run();
}

/** 'keep': a row linked to borrowed money keeps its kind and subtype. */
export type Classification = 'normal' | 'self' | 'bill' | 'keep';

export interface TxEdit {
  merchant: string | null;
  categoryId: number | null;
  mode: string | null;
  upiApp: string | null;
  note: string | null;
  classification: Classification;
}

/**
 * 3B Save. Classification rules:
 * - Normal keeps the original kind (an expense stays an expense, an income an income).
 *   A transfer turned Normal becomes an expense.
 * - Self-transfer / Card bill turn it into a transfer, out of every total.
 */
export function updateTx(db: AppDb, row: LedgerRow, e: TxEdit, now: number): void {
  let kind = row.kind;
  let subtype = row.subtype;
  if (e.classification === 'keep') {
    // unchanged
  } else if (e.classification === 'self') {
    kind = 'transfer';
    subtype = 'self_transfer';
  } else if (e.classification === 'bill') {
    kind = 'transfer';
    subtype = 'card_bill';
  } else if (row.kind === 'transfer') {
    kind = 'expense';
    subtype = null;
  }
  db.update(transactions)
    .set({
      kind,
      subtype,
      merchant: e.merchant,
      categoryId: kind === 'transfer' ? null : e.categoryId,
      mode: e.mode,
      upiApp: e.upiApp,
      note: e.note,
      needsReview: false,
      updatedAt: now,
    })
    .where(eq(transactions.id, row.id))
    .run();
}

/** Soft delete: the row disappears from every total but SMS dedupe still sees it. */
export function deleteTx(db: AppDb, id: number, now: number): void {
  db.update(transactions)
    .set({ deletedAt: now, updatedAt: now })
    .where(eq(transactions.id, id))
    .run();
}

/** Restore after Undo. */
export function restoreTx(db: AppDb, id: number, now: number): void {
  db.update(transactions)
    .set({ deletedAt: null, updatedAt: now })
    .where(eq(transactions.id, id))
    .run();
}

/** "Always assign X to Y": one rule per keyword (replaced if it exists). */
export function saveMerchantRule(
  db: AppDb,
  keyword: string,
  categoryId: number,
  now: number,
): void {
  const k = keyword.trim().toLowerCase();
  if (!k) return;
  db.transaction((tx) => {
    tx.delete(merchantRules)
      .where(sql`lower(${merchantRules.keyword}) = ${k}`)
      .run();
    tx.insert(merchantRules).values({ keyword: k, categoryId, createdAt: now }).run();
  });
}

export function needsReviewCount(db: AppDb): number {
  const r = db
    .select({ n: sql<number>`count(*)` })
    .from(transactions)
    .where(and(isNull(transactions.deletedAt), eq(transactions.needsReview, true)))
    .get();
  return Number(r?.n ?? 0);
}

/** Active borrowings with how much has been paid back. */
export function activeBorrowings(
  db: AppDb,
): { id: number; person: string; amount: number; paid: number; dueDate: number | null }[] {
  return db
    .select({
      id: borrowings.id,
      person: borrowings.person,
      amount: borrowings.amount,
      dueDate: borrowings.dueDate,
      paid: PAID_SUM,
    })
    .from(borrowings)
    .where(and(eq(borrowings.status, 'active'), eq(borrowings.direction, 'borrowed')))
    .all()
    .map((b) => ({ ...b, paid: Number(b.paid) }));
}

/** Adds a personal extra-money source (Appa, Amma…). Returns its id, or null if it exists. */
export function addExtraSource(db: AppDb, name: string): number | null {
  const n = name.trim().slice(0, 30);
  if (!n) return null;
  const existing = db
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.kind, 'extra'), sql`lower(${categories.name}) = ${n.toLowerCase()}`))
    .get();
  if (existing) return null;
  const maxSort = db
    .select({ s: sql<number>`coalesce(max(${categories.sort}), 0)` })
    .from(categories)
    .get();
  const r = db
    .insert(categories)
    .values({
      kind: 'extra',
      name: n,
      icon: 'user',
      colorSlot: 5,
      sort: Number(maxSort?.s ?? 0) + 1,
    })
    .returning({ id: categories.id })
    .get();
  return r.id;
}
