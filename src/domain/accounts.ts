/**
 * Screen 6 rules: bank flows, card utilisation, monthly limits (brief §7.6–7.7), the 6B
 * account form and the 6C bill payment. Pure functions.
 */
import { isValidLast4, NICKNAME_MAX, sanitizeLast4 } from './accountDraft';
import type { LedgerRow } from './ledger';
import { parseAmountInput, type Paise } from './money';

/* ---------- Bank flows ---------- */

export interface BankFlow {
  /** Income into the account + transfers into it. */
  inflow: Paise;
  /** Expenses from the account + transfers out of it (card bills included: the money left). */
  outflow: Paise;
  net: number;
  /** The part of outflow that was self-transfers and card bills (debt repayments not included). */
  transfersOut: Paise;
}

export function bankFlowFor(rows: readonly LedgerRow[], accountId: number): BankFlow {
  let inflow = 0;
  let outflow = 0;
  let transfersOut = 0;
  for (const r of rows) {
    const from = r.account?.id === accountId;
    const to = r.toAccount?.id === accountId;
    if (r.kind === 'income' && from) inflow += r.amount;
    else if (r.kind === 'expense' && from) outflow += r.amount;
    else if (r.kind === 'transfer') {
      if (from) {
        outflow += r.amount;
        if (r.subtype === 'self_transfer' || r.subtype === 'card_bill') transfersOut += r.amount;
      }
      if (to) inflow += r.amount;
    }
  }
  return { inflow, outflow, net: inflow - outflow, transfersOut };
}

/* ---------- Cards ---------- */

export type UsageTone = 'ok' | 'warn' | 'exp';

export interface CardUsage {
  /** Whole percent of the limit used (0 without a limit). */
  pct: number;
  available: Paise;
  tone: UsageTone;
}

/** Design: teal under 30%, amber from 30%, red from 70%. */
export function cardUsage(unbilled: Paise, limit: Paise | null): CardUsage {
  if (!limit || limit <= 0) return { pct: 0, available: 0, tone: 'ok' };
  const pct = Math.round((unbilled / limit) * 100);
  return {
    pct,
    available: Math.max(0, limit - unbilled),
    tone: pct >= 70 ? 'exp' : pct >= 30 ? 'warn' : 'ok',
  };
}

/** Minimum due: 5% of the bill, rounded up to the next whole rupee. */
export function minimumDue(bill: Paise): Paise {
  if (bill <= 0) return 0;
  return Math.ceil((bill * 0.05) / 100) * 100;
}

/* ---------- Monthly limits (§7.7) ---------- */

export interface LimitRow {
  categoryId: number;
  name: string;
  icon: string;
  colorSlot: number;
  spent: Paise;
  limit: Paise;
  pct: number;
  tone: UsageTone;
  /** limit − spent; negative when over. */
  left: number;
}

/** Teal below 80%, amber from 80%, red at 100% and above. */
export function limitTone(pct: number): UsageTone {
  return pct >= 100 ? 'exp' : pct >= 80 ? 'warn' : 'ok';
}

export function limitRows(
  categories: readonly { id: number; name: string; icon: string; colorSlot: number }[],
  budgets: ReadonlyMap<number, Paise>,
  spentByCategory: ReadonlyMap<number, Paise>,
): LimitRow[] {
  const out: LimitRow[] = [];
  for (const c of categories) {
    const limit = budgets.get(c.id);
    if (!limit) continue;
    const spent = spentByCategory.get(c.id) ?? 0;
    const pct = Math.round((spent / limit) * 100);
    out.push({
      ...c,
      categoryId: c.id,
      spent,
      limit,
      pct,
      tone: limitTone(pct),
      left: limit - spent,
    });
  }
  return out.sort((a, b) => b.pct - a.pct);
}

/* ---------- 6B · account form ---------- */

export interface AccountForm {
  type: 'bank' | 'card';
  nickname: string;
  bankName: string;
  last4: string;
  smsKeyword: string;
  smsTracking: boolean;
  limit: string;
  statementDay: number | null;
  dueDay: number | null;
}

export type AccountFormField = 'nickname' | 'last4' | 'limit' | 'statementDay' | 'dueDay';
export type AccountFormErrors = Partial<Record<AccountFormField, true>>;

export interface ValidAccountForm {
  type: 'bank' | 'card';
  nickname: string;
  bankName: string | null;
  last4: string;
  smsKeyword: string | null;
  smsTracking: boolean;
  creditLimit: Paise | null;
  statementDay: number | null;
  dueDay: number | null;
}

export const BANK_NAME_MAX = 30;
export const KEYWORD_MAX = 12;

/** Sender keyword: letters, digits and "-", upper case ("ad-hdfcbk" → "AD-HDFCBK"). */
export function sanitizeKeyword(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, KEYWORD_MAX);
}

export function validateAccountForm(
  f: AccountForm,
): { ok: true; value: ValidAccountForm } | { ok: false; errors: AccountFormErrors } {
  const errors: AccountFormErrors = {};
  const nickname = f.nickname.trim().slice(0, NICKNAME_MAX);
  // A full number (more than 4 digits) is refused, never cut down and kept.
  const typed = f.last4.trim().toUpperCase();
  const last4 = isValidLast4(typed) ? sanitizeLast4(typed) : '';
  if (!nickname) errors.nickname = true;
  if (!last4) errors.last4 = true;
  let creditLimit: Paise | null = null;
  const card = f.type === 'card';
  if (card) {
    if (f.limit.trim()) {
      const p = parseAmountInput(f.limit.replace(/,/g, ''));
      if (p.ok) creditLimit = p.paise;
      else errors.limit = true;
    }
    if (f.statementDay === null) errors.statementDay = true;
    if (f.dueDay === null) errors.dueDay = true;
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      type: f.type,
      nickname,
      bankName: f.bankName.trim().slice(0, BANK_NAME_MAX) || null,
      last4,
      smsKeyword: sanitizeKeyword(f.smsKeyword) || null,
      smsTracking: f.smsTracking,
      creditLimit: card ? creditLimit : null,
      statementDay: card ? f.statementDay : null,
      dueDay: card ? f.dueDay : null,
    },
  };
}

/* ---------- 6C · bill payment ---------- */

export type BillChoice = 'full' | 'min' | 'custom';

export function billAmount(choice: BillChoice, unbilled: Paise, custom: string): Paise | null {
  if (choice === 'full') return unbilled > 0 ? unbilled : null;
  if (choice === 'min') return unbilled > 0 ? minimumDue(unbilled) : null;
  const p = parseAmountInput(custom);
  return p.ok ? p.paise : null;
}
