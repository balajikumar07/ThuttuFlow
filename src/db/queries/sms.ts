/**
 * SMS ingest into the DB (brief §6, steps 7–10). The reading and deciding is pure (src/sms/).
 * - Idempotent: the dedupe key is unique, so the same SMS read twice is saved once. Hidden
 *   (linked or deleted) rows still hold their key, so they are never re-created either.
 * - Manual twin: if the user already entered the same amount and direction on that account
 *   within ±1 day, the manual row stays visible and the SMS row is stored hidden, linked to it.
 * - Self-transfers seen from both sides (debit SMS on one account, credit SMS on the other)
 *   are saved once.
 * - The SMS text is never stored.
 */
import { and, eq, gte, isNull, lt, sql } from 'drizzle-orm';

import { classifySms, type SkipReason, type SmsContext, type SmsInput, type SmsTxPlan } from '@/sms/classify';

import type { AppDb } from '../client';
import { accounts, categories, ignoredSenders, merchantRules, transactions } from '../schema';
import { getSettings, setSetting } from './settings';

const DAY = 86_400_000;

export function loadSmsContext(db: AppDb, opts: { ignoreActivation?: boolean } = {}): SmsContext {
  const s = getSettings(db);
  const sys = (code: string) =>
    db.select({ id: categories.id }).from(categories).where(eq(categories.systemCode, code)).get()?.id ?? null;
  return {
    activationTs: s.activation_ts,
    accounts: db
      .select({
        id: accounts.id,
        type: accounts.type,
        last4: accounts.last4,
        smsKeyword: accounts.smsKeyword,
        smsTracking: accounts.smsTracking,
      })
      .from(accounts)
      .where(isNull(accounts.archivedAt))
      .all(),
    ignored: db.select({ type: ignoredSenders.type, pattern: ignoredSenders.pattern }).from(ignoredSenders).all(),
    rules: db
      .select({ keyword: merchantRules.keyword, categoryId: merchantRules.categoryId })
      .from(merchantRules)
      .innerJoin(categories, eq(categories.id, merchantRules.categoryId))
      .where(isNull(categories.archivedAt))
      .all(),
    categories: { salary: sys('salary'), refund: sys('refund'), uncategorized: sys('uncategorized') },
    ignoreActivation: opts.ignoreActivation,
  };
}

export type IngestResult =
  | { status: 'saved'; id: number; plan: SmsTxPlan }
  | { status: 'linked'; id: number; manualId: number; plan: SmsTxPlan }
  | { status: 'duplicate'; plan: SmsTxPlan }
  | { status: 'transfer_pair'; plan: SmsTxPlan }
  | { status: 'skipped'; reason: SkipReason };

function near(at: number) {
  return and(gte(transactions.occurredAt, at - DAY), lt(transactions.occurredAt, at + DAY));
}

/**
 * The other side of a self-transfer already saved from the other account's SMS: a plain
 * credit / debit on one end of a saved transfer, or the same transfer seen twice.
 */
function transferPair(db: AppDb, p: SmsTxPlan): boolean {
  if (p.accountId === null) return false;
  const same =
    p.kind === 'transfer'
      ? and(eq(transactions.accountId, p.accountId), eq(transactions.toAccountId, p.toAccountId ?? -1))
      : p.kind === 'income'
        ? eq(transactions.toAccountId, p.accountId)
        : eq(transactions.accountId, p.accountId);
  return !!db
    .select({ id: transactions.id })
    .from(transactions)
    .where(
      and(
        isNull(transactions.deletedAt),
        eq(transactions.kind, 'transfer'),
        same,
        eq(transactions.amount, p.amount),
        near(p.occurredAt),
      ),
    )
    .get();
}

/** A manual entry for the same money that no SMS row is linked to yet. */
function manualTwin(db: AppDb, p: SmsTxPlan): number | null {
  if (p.accountId === null || p.kind === 'transfer') return null;
  const r = db
    .select({ id: transactions.id })
    .from(transactions)
    .where(
      and(
        isNull(transactions.deletedAt),
        eq(transactions.source, 'manual'),
        eq(transactions.kind, p.kind),
        eq(transactions.accountId, p.accountId),
        eq(transactions.amount, p.amount),
        near(p.occurredAt),
        sql`not exists (select 1 from transactions l where l.linked_tx_id = "transactions"."id")`,
      ),
    )
    .get();
  return r?.id ?? null;
}

export function ingestSms(db: AppDb, msg: SmsInput, now: number, ctx = loadSmsContext(db)): IngestResult {
  const d = classifySms(msg, ctx);
  if (d.action === 'skip') return { status: 'skipped', reason: d.reason };
  const p = d.plan;
  return db.transaction((tx) => {
    const dup = tx
      .select({ id: transactions.id })
      .from(transactions)
      .where(eq(transactions.dedupeKey, p.dedupeKey))
      .get();
    if (dup) return { status: 'duplicate', plan: p } as const;
    if (transferPair(tx as unknown as AppDb, p)) return { status: 'transfer_pair', plan: p } as const;
    const twin = manualTwin(tx as unknown as AppDb, p);
    const id = tx
      .insert(transactions)
      .values({
        kind: p.kind,
        subtype: p.subtype,
        amount: p.amount,
        occurredAt: p.occurredAt,
        accountId: p.accountId,
        toAccountId: p.toAccountId,
        categoryId: p.categoryId,
        merchant: p.merchant,
        note: p.unknownLast4 ? `Account ••${p.unknownLast4} isn’t added yet` : null,
        mode: p.mode,
        upiApp: p.upiApp,
        source: 'sms',
        ref: p.ref,
        dedupeKey: p.dedupeKey,
        needsReview: twin === null ? p.needsReview : false,
        linkedTxId: twin,
        createdAt: now,
        updatedAt: now,
        // Hidden behind the manual entry so the money is counted once.
        deletedAt: twin === null ? null : now,
      })
      .returning({ id: transactions.id })
      .get().id;
    return twin === null
      ? ({ status: 'saved', id, plan: p } as const)
      : ({ status: 'linked', id, manualId: twin, plan: p } as const);
  });
}

export interface BatchSummary {
  saved: number;
  linked: number;
  duplicate: number;
  skipped: number;
}

/**
 * Catch-up batch (Phase 9b calls this with inbox messages newer than the checkpoint).
 * Moves `sms_checkpoint_ts` to the newest message read.
 */
export function ingestBatch(db: AppDb, msgs: readonly SmsInput[], now: number): BatchSummary {
  const ctx = loadSmsContext(db);
  const sum: BatchSummary = { saved: 0, linked: 0, duplicate: 0, skipped: 0 };
  let newest = getSettings(db).sms_checkpoint_ts ?? 0;
  for (const m of [...msgs].sort((a, b) => a.receivedAt - b.receivedAt)) {
    const r = ingestSms(db, m, now, ctx);
    if (r.status === 'saved') sum.saved++;
    else if (r.status === 'linked') sum.linked++;
    else if (r.status === 'duplicate' || r.status === 'transfer_pair') sum.duplicate++;
    else sum.skipped++;
    newest = Math.max(newest, m.receivedAt);
  }
  if (newest > 0) setSetting(db, 'sms_checkpoint_ts', newest);
  return sum;
}
