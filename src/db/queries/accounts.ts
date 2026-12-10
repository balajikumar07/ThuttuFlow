/**
 * Screen 6 queries: add / edit / archive accounts, monthly limits, card bill payments.
 * Only the last 4 digits of any account or card are ever stored.
 */
import { and, eq, gte, isNull, lt, ne, or } from 'drizzle-orm';

import type { ValidAccountForm } from '@/domain/accounts';
import type { Paise } from '@/domain/money';

import type { AppDb } from '../client';
import { accounts, budgets, transactions } from '../schema';

export function saveAccount(
  db: AppDb,
  v: ValidAccountForm,
  id: number | null,
  now: number,
): number {
  const values = {
    type: v.type,
    nickname: v.nickname,
    bankName: v.bankName,
    last4: v.last4,
    smsKeyword: v.smsKeyword,
    smsTracking: v.smsTracking,
    creditLimit: v.creditLimit,
    statementDay: v.statementDay,
    dueDay: v.dueDay,
  };
  if (id !== null) {
    db.update(accounts).set(values).where(eq(accounts.id, id)).run();
    return id;
  }
  return db
    .insert(accounts)
    .values({ ...values, createdAt: now })
    .returning({ id: accounts.id })
    .get().id;
}

/** Archive: hidden from lists and pickers; its transactions and history stay. Cash can't be archived. */
export function archiveAccount(db: AppDb, id: number, now: number): void {
  db.update(accounts)
    .set({ archivedAt: now })
    .where(and(eq(accounts.id, id), ne(accounts.type, 'cash')))
    .run();
}

export function getBudgets(db: AppDb): Map<number, Paise> {
  return new Map(
    db
      .select()
      .from(budgets)
      .all()
      .map((b) => [b.categoryId, b.monthlyLimit]),
  );
}

/** 6E Save: the given map becomes the full set of limits (missing = no limit). */
export function saveBudgets(db: AppDb, limits: ReadonlyMap<number, Paise>): void {
  db.transaction((tx) => {
    tx.delete(budgets).run();
    for (const [categoryId, monthlyLimit] of limits) {
      if (monthlyLimit > 0) tx.insert(budgets).values({ categoryId, monthlyLimit }).run();
    }
  });
}

/**
 * The bank debit SMS that is probably this bill payment: from that bank, same amount,
 * within ±1 day, not already a transfer.
 */
export function findBillSms(
  db: AppDb,
  bankId: number,
  amount: Paise,
  at: number,
): { id: number; occurredAt: number } | null {
  const day = 86_400_000;
  return (
    db
      .select({ id: transactions.id, occurredAt: transactions.occurredAt })
      .from(transactions)
      .where(
        and(
          isNull(transactions.deletedAt),
          eq(transactions.source, 'sms'),
          eq(transactions.kind, 'expense'),
          eq(transactions.accountId, bankId),
          eq(transactions.amount, amount),
          gte(transactions.occurredAt, at - day),
          lt(transactions.occurredAt, at + day),
        ),
      )
      .get() ?? null
  );
}

/**
 * 6C Save. Links the matching SMS debit (it becomes the card_bill transfer) or adds a new
 * manual transfer. Either way it is never spending.
 */
export function saveBillPayment(
  db: AppDb,
  p: { fromId: number; cardId: number; amount: Paise; at: number; linkTxId: number | null },
  now: number,
): number {
  if (p.linkTxId !== null) {
    db.update(transactions)
      .set({
        kind: 'transfer',
        subtype: 'card_bill',
        toAccountId: p.cardId,
        categoryId: null,
        needsReview: false,
        updatedAt: now,
      })
      .where(eq(transactions.id, p.linkTxId))
      .run();
    return p.linkTxId;
  }
  return db
    .insert(transactions)
    .values({
      kind: 'transfer',
      subtype: 'card_bill',
      amount: p.amount,
      occurredAt: p.at,
      accountId: p.fromId,
      toAccountId: p.cardId,
      mode: 'Card bill',
      source: 'manual',
      createdAt: now,
      updatedAt: now,
    })
    .returning({ id: transactions.id })
    .get().id;
}

/** Rows that touch an account (either side), used to block nothing but kept for tests. */
export function accountTxCount(db: AppDb, id: number): number {
  return db
    .select({ id: transactions.id })
    .from(transactions)
    .where(
      and(
        isNull(transactions.deletedAt),
        or(eq(transactions.accountId, id), eq(transactions.toAccountId, id)),
      ),
    )
    .all().length;
}
