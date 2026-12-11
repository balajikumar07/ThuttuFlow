/**
 * Ledger rules (brief §7 and Screen 3). Pure: rows come from the DB, everything here is
 * filtering, totals and grouping.
 * - Transfers (self-transfer, card bill) never count in In / Out.
 * - Default order: oldest first.
 */
import { dayKeyOf, formatDayHeader } from './dates';
import type { Paise } from './money';

export type TxKind = 'expense' | 'income' | 'transfer';
export type TxSubtype = 'card_bill' | 'self_transfer' | 'debt_repayment' | 'borrowed_in' | null;

export interface AccountRef {
  id: number;
  type: 'bank' | 'card' | 'cash';
  nickname: string;
  last4: string | null;
}

export interface CategoryRef {
  id: number;
  kind: 'expense' | 'extra' | 'system';
  name: string;
  icon: string;
  colorSlot: number;
  systemCode: string | null;
}

export interface LedgerRow {
  id: number;
  kind: TxKind;
  subtype: TxSubtype;
  amount: Paise;
  occurredAt: number;
  merchant: string | null;
  note: string | null;
  mode: string | null;
  upiApp: string | null;
  source: 'sms' | 'manual';
  ref: string | null;
  needsReview: boolean;
  account: AccountRef | null;
  toAccount: AccountRef | null;
  category: CategoryRef | null;
}

/** inc / exp / xfer for colours, signs and the Money component. */
export function displayKind(r: Pick<LedgerRow, 'kind'>): 'inc' | 'exp' | 'xfer' {
  return r.kind === 'income' ? 'inc' : r.kind === 'expense' ? 'exp' : 'xfer';
}

/** "HDFC ••4821" style; cash shows its name only. */
export function accountShort(a: AccountRef | null): string {
  if (!a) return '';
  return a.last4 ? `${a.nickname} ••${a.last4}` : a.nickname;
}

export function accountLong(a: AccountRef | null): string {
  if (!a) return '';
  return a.last4 ? `${a.nickname} •••• ${a.last4}` : a.nickname;
}

export function rowTitle(r: LedgerRow): string {
  if (r.merchant?.trim()) return r.merchant.trim();
  if (r.kind === 'income' && r.category?.kind === 'extra') return `Extra: ${r.category.name}`;
  if (r.subtype === 'debt_repayment') return 'Borrowed money repaid';
  if (r.subtype === 'borrowed_in') return 'Borrowed money received';
  if (r.kind === 'transfer') {
    return r.subtype === 'card_bill'
      ? `${r.toAccount?.nickname ?? 'Card'} bill payment`
      : `Transfer to ${r.toAccount?.nickname ?? 'account'}`;
  }
  return r.category?.name ?? (r.kind === 'income' ? 'Income' : 'Expense');
}

/** "Debit" / "Credit" / "Self-transfer" / "Card bill" / "Debt repayment" / "Borrowed". */
export function kindLabel(r: Pick<LedgerRow, 'kind' | 'subtype'>): string {
  if (r.kind === 'income') return 'Credit';
  if (r.kind === 'expense') return 'Debit';
  if (r.subtype === 'debt_repayment') return 'Debt repayment';
  if (r.subtype === 'borrowed_in') return 'Borrowed';
  return r.subtype === 'card_bill' ? 'Card bill' : 'Self-transfer';
}

export type TypeFilter = 'all' | 'debit' | 'credit' | 'self' | 'bill';

export interface LedgerFilter {
  type: TypeFilter;
  accountId: number | null;
  categoryId: number | null;
  upi: string | null;
  review: boolean;
  q: string;
}

export const NO_FILTER: LedgerFilter = {
  type: 'all',
  accountId: null,
  categoryId: null,
  upi: null,
  review: false,
  q: '',
};

export function isFiltered(f: LedgerFilter): boolean {
  return (
    f.type !== 'all' ||
    f.accountId !== null ||
    f.categoryId !== null ||
    f.upi !== null ||
    f.review ||
    f.q.trim() !== ''
  );
}

/** "₹349.50" → "349.50"; "1,200" → "1200". */
function normalizeQuery(q: string): string {
  return q
    .trim()
    .toLowerCase()
    .replace(/[₹,\s]/g, '');
}

/** Amount strings a user might type for this row: "349.50", "349.5", "349". */
function amountForms(p: Paise): string[] {
  const rupees = Math.floor(p / 100);
  const paise = p % 100;
  const forms = [String(rupees)];
  if (paise) {
    forms.push(`${rupees}.${String(paise).padStart(2, '0')}`);
    if (paise % 10 === 0) forms.push(`${rupees}.${paise / 10}`);
  } else forms.push(`${rupees}.00`);
  return forms;
}

export function matchesSearch(r: LedgerRow, q: string): boolean {
  const n = normalizeQuery(q);
  if (!n) return true;
  const text = [
    rowTitle(r),
    r.merchant ?? '',
    r.note ?? '',
    r.account?.nickname ?? '',
    r.account?.last4 ?? '',
    r.toAccount?.nickname ?? '',
    r.toAccount?.last4 ?? '',
    r.category?.name ?? '',
    r.upiApp ?? '',
  ]
    .join(' ')
    .toLowerCase();
  if (text.includes(q.trim().toLowerCase())) return true;
  return amountForms(r.amount).some((f) => f.startsWith(n));
}

export function matchesFilter(r: LedgerRow, f: LedgerFilter): boolean {
  if (f.type === 'debit' && r.kind !== 'expense') return false;
  if (f.type === 'credit' && r.kind !== 'income') return false;
  if (f.type === 'self' && !(r.kind === 'transfer' && r.subtype === 'self_transfer')) return false;
  if (f.type === 'bill' && !(r.kind === 'transfer' && r.subtype === 'card_bill')) return false;
  if (f.accountId !== null && r.account?.id !== f.accountId && r.toAccount?.id !== f.accountId)
    return false;
  if (f.categoryId !== null && r.category?.id !== f.categoryId) return false;
  if (f.upi !== null && r.upiApp !== f.upi) return false;
  if (f.review && !r.needsReview) return false;
  return matchesSearch(r, f.q);
}

export function filterRows(rows: readonly LedgerRow[], f: LedgerFilter): LedgerRow[] {
  return rows.filter((r) => matchesFilter(r, f));
}

export interface Totals {
  count: number;
  inPaise: Paise;
  outPaise: Paise;
}

/** In = income, Out = expense. Transfers are counted in Count only. */
export function totals(rows: readonly LedgerRow[]): Totals {
  let inPaise = 0;
  let outPaise = 0;
  for (const r of rows) {
    if (r.kind === 'income') inPaise += r.amount;
    else if (r.kind === 'expense') outPaise += r.amount;
  }
  return { count: rows.length, inPaise, outPaise };
}

export interface DaySection {
  key: string;
  title: string;
  /** income − expense for the day (transfers excluded). Signed paise. */
  net: number;
  data: LedgerRow[];
}

export function groupByDay(rows: readonly LedgerRow[], order: 'asc' | 'desc'): DaySection[] {
  const sorted = [...rows].sort((a, b) =>
    order === 'asc'
      ? a.occurredAt - b.occurredAt || a.id - b.id
      : b.occurredAt - a.occurredAt || b.id - a.id,
  );
  const out: DaySection[] = [];
  for (const r of sorted) {
    const key = dayKeyOf(r.occurredAt);
    let s = out[out.length - 1];
    if (!s || s.key !== key) {
      s = { key, title: formatDayHeader(r.occurredAt), net: 0, data: [] };
      out.push(s);
    }
    s.data.push(r);
    if (r.kind === 'income') s.net += r.amount;
    else if (r.kind === 'expense') s.net -= r.amount;
  }
  return out;
}

/** UPI apps present in the rows, for the filter chip. */
export function upiApps(rows: readonly LedgerRow[]): string[] {
  return [...new Set(rows.map((r) => r.upiApp).filter((u): u is string => !!u))].sort();
}
