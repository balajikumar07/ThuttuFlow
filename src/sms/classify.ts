/**
 * Parsed SMS + the user's accounts and rules → what to save (brief §6, steps 1–2 and 5–7).
 * Pure. The DB part (dedupe lookup, manual-twin link, insert) is in db/queries/sms.ts.
 */
import { dayKeyOf } from '@/domain/dates';
import type { Paise } from '@/domain/money';

import { bankOfSender, isCardSender, matchesKeyword, normalizeSender } from './banks';
import { digitsMatch, parseSms, type BodyTime, type JunkReason, type ParsedSms, type SmsMode } from './parse';

export interface SmsInput {
  sender: string;
  body: string;
  /** When the phone received it (epoch ms). */
  receivedAt: number;
  /** UPI app seen paying at about this time (Phase 9b tagging), e.g. "Google Pay". */
  upiApp?: string | null;
}

export interface SmsAccount {
  id: number;
  type: 'bank' | 'card' | 'cash';
  last4: string | null;
  smsKeyword: string | null;
  smsTracking: boolean;
}

export interface SmsContext {
  /** null = tracking not started: everything is skipped unless `ignoreActivation`. */
  activationTs: number | null;
  accounts: readonly SmsAccount[];
  ignored: readonly { type: 'sender' | 'keyword'; pattern: string }[];
  rules: readonly { keyword: string; categoryId: number }[];
  categories: { salary: number | null; refund: number | null; uncategorized: number | null };
  /** Test box only: read even if tracking is off. */
  ignoreActivation?: boolean;
}

export type SkipReason =
  | JunkReason
  | 'no_amount'
  | 'no_direction'
  | 'before_activation'
  | 'not_tracking'
  | 'not_bank'
  | 'ignored_sender'
  | 'ignored_keyword'
  | 'account_off'
  | 'unknown_account';

export interface SmsTxPlan {
  kind: 'expense' | 'income' | 'transfer';
  subtype: 'card_bill' | 'self_transfer' | null;
  amount: Paise;
  occurredAt: number;
  accountId: number | null;
  toAccountId: number | null;
  categoryId: number | null;
  merchant: string | null;
  mode: SmsMode | null;
  /** Only for UPI payments, when UPI tagging found the app. */
  upiApp: string | null;
  ref: string | null;
  needsReview: boolean;
  dedupeKey: string;
}

export type Decision =
  | { action: 'save'; plan: SmsTxPlan; parsed: ParsedSms }
  | { action: 'skip'; reason: SkipReason };

const TWO_MIN = 120_000;
const WEEK = 7 * 86_400_000;

/** dedupe_key: the reference if present, else direction + amount + last 4 + time to 2 min. */
export function dedupeKey(
  p: Pick<ParsedSms, 'direction' | 'amount' | 'ref'>,
  last4: string | null,
  occurredAt: number,
): string {
  if (p.ref) return `ref:${p.ref}`;
  return `h:${p.direction}:${p.amount}:${last4 ?? '----'}:${Math.round(occurredAt / TWO_MIN)}`;
}

/** First merchant rule whose keyword is inside the merchant (then the whole text). */
export function ruleCategory(
  rules: SmsContext['rules'],
  merchant: string | null,
  body: string,
): number | null {
  const hay = [merchant ?? '', body].map((s) => s.toLowerCase());
  for (const h of hay) {
    for (const r of rules) {
      const k = r.keyword.trim().toLowerCase();
      if (k && h.includes(k)) return r.categoryId;
    }
  }
  return null;
}

/**
 * When it happened: the time written in the SMS if it is a plausible earlier moment (up to a
 * week before receipt); a date without a time on another day counts as noon that day;
 * otherwise the receive time.
 */
export function occurredAt(body: BodyTime | null, receivedAt: number): number {
  if (body === null) return receivedAt;
  if (body.at > receivedAt + 5 * 60_000 || body.at < receivedAt - WEEK) return receivedAt;
  if (!body.hasTime && dayKeyOf(body.at) === dayKeyOf(receivedAt)) return receivedAt;
  return body.at;
}

export function classifySms(msg: SmsInput, ctx: SmsContext): Decision {
  // 1. Time gate.
  if (!ctx.ignoreActivation) {
    if (ctx.activationTs === null) return { action: 'skip', reason: 'not_tracking' };
    if (msg.receivedAt < ctx.activationTs) return { action: 'skip', reason: 'before_activation' };
  }
  // 2. Sender filter.
  const sender = normalizeSender(msg.sender);
  for (const ig of ctx.ignored) {
    if (ig.type === 'sender' && sender.includes(ig.pattern.toUpperCase())) {
      return { action: 'skip', reason: 'ignored_sender' };
    }
  }
  const known = bankOfSender(sender) !== null || ctx.accounts.some((a) => matchesKeyword(sender, a.smsKeyword));
  if (!known) return { action: 'skip', reason: 'not_bank' };
  const lower = msg.body.toLowerCase();
  for (const ig of ctx.ignored) {
    if (ig.type === 'keyword' && lower.includes(ig.pattern.toLowerCase())) {
      return { action: 'skip', reason: 'ignored_keyword' };
    }
  }
  // 3–4. Junk and parse.
  const r = parseSms(msg.body);
  if (!r.ok) return { action: 'skip', reason: r.reason };
  const p = r.value;

  // 5. Accounts by last 4 (in the order the text mentions them).
  const matched: SmsAccount[] = [];
  for (const d of p.digits) {
    // Exact digits win over a tail match, so X123 never takes an SMS meant for 4123.
    const acc =
      ctx.accounts.find((x) => digitsMatch(x.last4, d, true)) ?? ctx.accounts.find((x) => digitsMatch(x.last4, d));
    if (acc && !matched.includes(acc)) matched.push(acc);
  }
  const firstBank = matched.find((x) => x.type === 'bank') ?? null;
  const firstCard = matched.find((x) => x.type === 'card') ?? null;
  const cardSms = isCardSender(sender) || p.mentionsCard;

  // Card bill paid from a bank account: bank → card transfer, never spending. It needs the
  // paying bank account, or a bank (not card-issuer) SMS that says bill / towards.
  const isBill =
    p.direction === 'debit' &&
    p.cardBill &&
    firstCard !== null &&
    (firstBank !== null || (!isCardSender(sender) && /\b(bill|towards)\b/i.test(msg.body)));

  let source: SmsAccount | null = isBill
    ? firstBank
    : ((cardSms ? firstCard : null) ?? matched[0] ?? null);
  const other = isBill ? null : (matched.find((x) => x !== source) ?? null);
  // No digits at all: the one account whose SMS keyword matches the sender.
  if (!source && !isBill && p.digits.length === 0) {
    const kw = ctx.accounts.filter((x) => matchesKeyword(sender, x.smsKeyword));
    if (kw.length === 1) source = kw[0]!;
  }
  if (source && !source.smsTracking) return { action: 'skip', reason: 'account_off' };
  // Only accounts the user added are tracked (owner, 2026-12-15). Saving the others would
  // count money twice: a transfer to your own un-added account would show as spending on
  // one side and income on the other.
  if (!source && !isBill) return { action: 'skip', reason: 'unknown_account' };

  const at = occurredAt(p.bodyTime, msg.receivedAt);
  const base = {
    amount: p.amount,
    occurredAt: at,
    accountId: source?.id ?? null,
    merchant: p.merchant,
    mode: p.mode,
    upiApp: p.mode === 'UPI' ? (msg.upiApp ?? null) : null,
    ref: p.ref,
    dedupeKey: dedupeKey(p, (source ?? firstCard)?.last4 ?? null, at),
  };

  // 6. Classify.
  if (isBill && firstCard) {
    return {
      action: 'save',
      parsed: p,
      plan: {
        ...base,
        kind: 'transfer',
        subtype: 'card_bill',
        toAccountId: firstCard.id,
        categoryId: null,
        merchant: null,
        // Paying account unknown: the user picks it.
        needsReview: source === null,
      },
    };
  }
  if (p.direction === 'debit') {
    if (source?.type === 'bank' && other?.type === 'bank') {
      return {
        action: 'save',
        parsed: p,
        plan: { ...base, kind: 'transfer', subtype: 'self_transfer', toAccountId: other.id, categoryId: null, merchant: null, needsReview: false },
      };
    }
    const cat = ruleCategory(ctx.rules, p.merchant, msg.body);
    return {
      action: 'save',
      parsed: p,
      plan: {
        ...base,
        kind: 'expense',
        subtype: null,
        toAccountId: null,
        categoryId: cat ?? ctx.categories.uncategorized,
        needsReview: cat === null || source === null,
      },
    };
  }

  // Credit.
  if (source?.type === 'bank' && other?.type === 'bank') {
    // Money in from my own other account: a self-transfer from `other` to `source`.
    return {
      action: 'save',
      parsed: p,
      plan: {
        ...base,
        kind: 'transfer',
        subtype: 'self_transfer',
        accountId: other.id,
        toAccountId: source.id,
        categoryId: null,
        merchant: null,
        needsReview: false,
      },
    };
  }
  const category = p.salary ? ctx.categories.salary : p.refund ? ctx.categories.refund : null;
  return {
    action: 'save',
    parsed: p,
    plan: {
      ...base,
      kind: 'income',
      subtype: null,
      toAccountId: null,
      categoryId: category,
      needsReview: category === null || source === null,
    },
  };
}
