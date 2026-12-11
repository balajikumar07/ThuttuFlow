/**
 * Screen 5 queries: borrowed / lent entries, payments, and linking bank SMS rows so the same
 * money is never counted twice. Linked rows become transfers (`borrowed_in`,
 * `debt_repayment`), which are never income or spending.
 */
import { and, desc, eq, gte, inArray, isNull, lt, sql } from 'drizzle-orm';

import type {
  BorrowItem,
  DebitCandidate,
  Direction,
  Method,
  PersonHistory,
  ValidBorrow,
} from '@/domain/borrowed';
import type { Paise } from '@/domain/money';

import type { AppDb } from '../client';
import { accounts, borrowings, borrowPayments, transactions } from '../schema';

/**
 * Total paid back on a borrowing. Plain SQL with explicit table names: Drizzle prints columns
 * without the table in a one-table select, and an unqualified "id" would mean borrow_payments.id.
 */
const PAID_SUM = sql<number>`coalesce((select sum(bp.amount) from borrow_payments bp where bp.borrowing_id = "borrowings"."id"), 0)`;

const DAY = 86_400_000;

/** The database or an open transaction on it. */
type DbOrTx = AppDb | Parameters<Parameters<AppDb['transaction']>[0]>[0];

/** Every entry of one direction, with paid total and how the last payment was made. */
export function listBorrowings(db: AppDb, direction: Direction): BorrowItem[] {
  const rows = db
    .select({
      id: borrowings.id,
      direction: borrowings.direction,
      person: borrowings.person,
      amount: borrowings.amount,
      borrowedOn: borrowings.borrowedOn,
      dueDate: borrowings.dueDate,
      receivedVia: borrowings.receivedVia,
      note: borrowings.note,
      status: borrowings.status,
      settledOn: borrowings.settledOn,
      paid: PAID_SUM,
    })
    .from(borrowings)
    .where(eq(borrowings.direction, direction))
    .orderBy(desc(borrowings.borrowedOn), desc(borrowings.id))
    .all();
  if (rows.length === 0) return [];
  const pays = db
    .select({
      borrowingId: borrowPayments.borrowingId,
      method: borrowPayments.method,
      account: accounts.nickname,
    })
    .from(borrowPayments)
    .leftJoin(transactions, eq(transactions.id, borrowPayments.linkedTxId))
    .leftJoin(accounts, eq(accounts.id, transactions.accountId))
    .where(
      inArray(
        borrowPayments.borrowingId,
        rows.map((r) => r.id),
      ),
    )
    .orderBy(borrowPayments.paidOn, borrowPayments.id)
    .all();
  const last = new Map<number, { method: Method; account: string | null }>();
  for (const p of pays) last.set(p.borrowingId, { method: p.method, account: p.account });
  return rows.map((r) => ({
    ...r,
    paid: Number(r.paid),
    lastMethod: last.get(r.id)?.method ?? null,
    lastAccount: last.get(r.id)?.account ?? null,
  }));
}

export function getBorrowing(db: AppDb, id: number): BorrowItem | null {
  const dir = db
    .select({ d: borrowings.direction })
    .from(borrowings)
    .where(eq(borrowings.id, id))
    .get();
  if (!dir) return null;
  return listBorrowings(db, dir.d).find((b) => b.id === id) ?? null;
}

export interface BorrowPaymentRow {
  id: number;
  amount: Paise;
  paidOn: number;
  method: Method;
  note: string | null;
  account: string | null;
}

export function listPayments(db: AppDb, borrowingId: number): BorrowPaymentRow[] {
  return db
    .select({
      id: borrowPayments.id,
      amount: borrowPayments.amount,
      paidOn: borrowPayments.paidOn,
      method: borrowPayments.method,
      note: borrowPayments.note,
      account: accounts.nickname,
    })
    .from(borrowPayments)
    .leftJoin(transactions, eq(transactions.id, borrowPayments.linkedTxId))
    .leftJoin(accounts, eq(accounts.id, transactions.accountId))
    .where(eq(borrowPayments.borrowingId, borrowingId))
    .orderBy(borrowPayments.paidOn, borrowPayments.id)
    .all();
}

/** Past people (both directions) for the name suggestions in 5B. */
export function personHistory(db: AppDb, direction: Direction): PersonHistory[] {
  const rows = db
    .select({
      person: borrowings.person,
      borrowedOn: borrowings.borrowedOn,
      status: borrowings.status,
    })
    .from(borrowings)
    .where(eq(borrowings.direction, direction))
    .all();
  const map = new Map<string, PersonHistory>();
  for (const r of rows) {
    const k = r.person.trim().toLowerCase();
    const h = map.get(k);
    if (!h) {
      map.set(k, {
        person: r.person.trim(),
        entries: 1,
        lastOn: r.borrowedOn,
        allSettled: r.status === 'settled',
      });
    } else {
      h.entries += 1;
      if (r.borrowedOn > h.lastOn) {
        h.lastOn = r.borrowedOn;
        h.person = r.person.trim();
      }
      h.allSettled = h.allSettled && r.status === 'settled';
    }
  }
  return [...map.values()];
}

/**
 * The bank credit SMS that is probably this borrowed money: same amount, within ±1 day,
 * still a plain income (not already linked to anything).
 */
export function findBorrowCredit(
  db: AppDb,
  amount: Paise,
  at: number,
): { id: number; occurredAt: number; accountId: number | null; merchant: string | null } | null {
  return (
    db
      .select({
        id: transactions.id,
        occurredAt: transactions.occurredAt,
        accountId: transactions.accountId,
        merchant: transactions.merchant,
      })
      .from(transactions)
      .innerJoin(accounts, eq(accounts.id, transactions.accountId))
      .where(
        and(
          isNull(transactions.deletedAt),
          eq(transactions.source, 'sms'),
          eq(transactions.kind, 'income'),
          eq(accounts.type, 'bank'),
          eq(transactions.amount, amount),
          gte(transactions.occurredAt, at - DAY),
          lt(transactions.occurredAt, at + DAY),
        ),
      )
      .orderBy(desc(transactions.occurredAt))
      .get() ?? null
  );
}

/**
 * 5C: bank debits from the last 14 days that are still plain expenses (not linked, not a
 * card swipe), newest first. Ranking happens in the domain (`rankDebits`).
 */
export function listRepayDebits(
  db: AppDb,
  now: number,
  days = 14,
): (DebitCandidate & { account: string | null; last4: string | null })[] {
  return db
    .select({
      id: transactions.id,
      amount: transactions.amount,
      occurredAt: transactions.occurredAt,
      merchant: transactions.merchant,
      accountId: transactions.accountId,
      account: accounts.nickname,
      last4: accounts.last4,
    })
    .from(transactions)
    .innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .where(
      and(
        isNull(transactions.deletedAt),
        eq(transactions.source, 'sms'),
        eq(transactions.kind, 'expense'),
        eq(accounts.type, 'bank'),
        gte(transactions.occurredAt, now - days * DAY),
        lt(transactions.occurredAt, now + DAY),
      ),
    )
    .orderBy(desc(transactions.occurredAt))
    .all();
}

/** Turns a bank credit into "borrowed money received": a transfer into that bank, not income. */
function markBorrowedIn(db: DbOrTx, txId: number, now: number): void {
  const tx = db
    .select({ accountId: transactions.accountId, kind: transactions.kind })
    .from(transactions)
    .where(eq(transactions.id, txId))
    .get();
  if (!tx || tx.kind !== 'income') return;
  db.update(transactions)
    .set({
      kind: 'transfer',
      subtype: 'borrowed_in',
      toAccountId: tx.accountId,
      accountId: null,
      categoryId: null,
      needsReview: false,
      updatedAt: now,
    })
    .where(eq(transactions.id, txId))
    .run();
}

/** Turns a bank debit into "debt repayment": a transfer out of that bank, not spending. */
function markDebtRepayment(db: DbOrTx, txId: number, now: number): void {
  db.update(transactions)
    .set({
      kind: 'transfer',
      subtype: 'debt_repayment',
      toAccountId: null,
      categoryId: null,
      needsReview: false,
      updatedAt: now,
    })
    .where(and(eq(transactions.id, txId), eq(transactions.kind, 'expense')))
    .run();
}

/** 5B Save. Optionally links the bank credit SMS of the borrowed money (borrowed only). */
export function saveBorrowing(
  db: AppDb,
  v: ValidBorrow,
  linkCreditTxId: number | null,
  now: number,
): number {
  return db.transaction((tx) => {
    const id = tx
      .insert(borrowings)
      .values({
        direction: v.direction,
        person: v.person,
        amount: v.amount,
        borrowedOn: v.borrowedOn,
        dueDate: v.dueDate,
        plan: v.plan,
        receivedVia: v.receivedVia,
        note: v.note,
        status: 'active',
      })
      .returning({ id: borrowings.id })
      .get().id;
    if (linkCreditTxId !== null && v.direction === 'borrowed' && v.receivedVia === 'bank') {
      markBorrowedIn(tx, linkCreditTxId, now);
    }
    return id;
  });
}

export interface PaymentInput {
  borrowingId: number;
  amount: Paise;
  paidOn: number;
  method: Method;
  /** A debit to link (borrowed only; a bank debit from 5C or any expense from 3B): it becomes `debt_repayment`. */
  linkTxId: number | null;
  note: string | null;
}

/**
 * 5C Save. Adds the payment; links the debit; at ₹0 left the entry moves to Settled with the
 * payment date. Refuses more than what is left. Returns whether it is now settled.
 */
export function addPayment(db: AppDb, p: PaymentInput, now: number): { settled: boolean } {
  return db.transaction((tx) => {
    const b = tx
      .select({
        amount: borrowings.amount,
        status: borrowings.status,
        direction: borrowings.direction,
        paid: PAID_SUM,
      })
      .from(borrowings)
      .where(eq(borrowings.id, p.borrowingId))
      .get();
    if (!b || b.status !== 'active') throw new Error('borrowing not active');
    const paid = Number(b.paid);
    if (p.amount <= 0 || p.amount > b.amount - paid) throw new Error('payment more than left');
    const linkTxId = b.direction === 'borrowed' ? p.linkTxId : null;
    tx.insert(borrowPayments)
      .values({
        borrowingId: p.borrowingId,
        amount: p.amount,
        paidOn: p.paidOn,
        method: p.method,
        linkedTxId: linkTxId,
        note: p.note,
      })
      .run();
    if (linkTxId !== null) markDebtRepayment(tx, linkTxId, now);
    const settled = paid + p.amount >= b.amount;
    if (settled) {
      tx.update(borrowings)
        .set({ status: 'settled', settledOn: p.paidOn })
        .where(eq(borrowings.id, p.borrowingId))
        .run();
    }
    return { settled };
  });
}
