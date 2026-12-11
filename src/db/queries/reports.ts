/** Screen 8 queries. Pure shaping lives in domain/reports.ts. */
import { and, asc, eq, gte, isNull, lt, sql } from 'drizzle-orm';

import type { Range } from '@/domain/dates';
import type { Settlement } from '@/domain/reports';

import type { AppDb } from '../client';
import { borrowings, borrowPayments, transactions } from '../schema';

/** Repayments of borrowed / lent money in [start, end), oldest first. */
export function loadSettlements(db: AppDb, range: Range): Settlement[] {
  return db
    .select({
      id: borrowPayments.id,
      paidOn: borrowPayments.paidOn,
      person: borrowings.person,
      direction: borrowings.direction,
      amount: borrowPayments.amount,
      method: borrowPayments.method,
      note: borrowPayments.note,
    })
    .from(borrowPayments)
    .innerJoin(borrowings, eq(borrowPayments.borrowingId, borrowings.id))
    .where(and(gte(borrowPayments.paidOn, range.start), lt(borrowPayments.paidOn, range.end)))
    .orderBy(asc(borrowPayments.paidOn), asc(borrowPayments.id))
    .all();
}

/** Oldest live transaction time, or null when there are none. */
export function firstTxTs(db: AppDb): number | null {
  const r = db
    .select({ t: sql<number | null>`min(${transactions.occurredAt})` })
    .from(transactions)
    .where(isNull(transactions.deletedAt))
    .get();
  return r?.t === null || r?.t === undefined ? null : Number(r.t);
}

/** Live transactions added after `since` (all of them when null): the 2D reminder line. */
export function txAddedSince(db: AppDb, since: number | null): number {
  const where =
    since === null
      ? isNull(transactions.deletedAt)
      : and(isNull(transactions.deletedAt), gte(transactions.createdAt, since));
  return Number(
    db
      .select({ n: sql<number>`count(*)` })
      .from(transactions)
      .where(where)
      .get()?.n ?? 0,
  );
}
