/**
 * Screen 5 rules: borrowed and lent money (brief Screen 5, §7.5).
 * - Lives in `borrowings` / `borrow_payments`; never income or spending.
 * - A linked bank credit becomes a `borrowed_in` transfer, a linked repayment debit a
 *   `debt_repayment` transfer, so neither is counted twice or as spending.
 * - Overdue: due date before today (IST) and not settled.
 * - Home "Borrowed due" and this screen use the same sums (`borrowedDue` = `borrowSummary`).
 */
import { borrowDueDate, LENDER_MAX, NOTE_MAX, type BorrowPlan } from './addEntry';
import { addMonthsYM, daysInMonth, istParts, istStartOfDay } from './dates';
import { parseAmountInput, type AmountError, type Paise } from './money';

export type Direction = 'borrowed' | 'lent';
export type Method = 'cash' | 'bank';
export type DueBucket = 'overdue' | 'this_month' | 'next_month' | 'later';
export type BorrowFilter = 'all' | 'this_month' | 'next_month' | 'overdue';

export interface BorrowItem {
  id: number;
  direction: Direction;
  person: string;
  amount: Paise;
  paid: Paise;
  borrowedOn: number;
  dueDate: number | null;
  receivedVia: Method;
  note: string | null;
  status: 'active' | 'settled';
  settledOn: number | null;
  /** How the last payment was made, for the Settled card ("Paid as cash"). */
  lastMethod: Method | null;
  /** Nickname of the bank account of the last linked payment, if any. */
  lastAccount: string | null;
}

export function amountLeft(b: Pick<BorrowItem, 'amount' | 'paid'>): Paise {
  return Math.max(0, b.amount - b.paid);
}

/** Repaid share 0–100, whole percent. */
export function repaidPct(b: Pick<BorrowItem, 'amount' | 'paid'>): number {
  if (b.amount <= 0) return 0;
  return Math.min(100, Math.round((Math.min(b.paid, b.amount) / b.amount) * 100));
}

/** Start of today and the ends of this and next month (exclusive), all IST. */
function bounds(now: number) {
  const t = istParts(now);
  const today = istStartOfDay(t.y, t.m, t.d);
  const thisEnd = istStartOfDay(t.y, t.m, daysInMonth(t.y, t.m) + 1);
  const nm = addMonthsYM(t.y, t.m, 1);
  const nextEnd = istStartOfDay(nm.y, nm.m, daysInMonth(nm.y, nm.m) + 1);
  return { today, thisEnd, nextEnd };
}

export function dueBucket(dueDate: number | null, now: number): DueBucket {
  if (dueDate === null) return 'later';
  const b = bounds(now);
  if (dueDate < b.today) return 'overdue';
  if (dueDate < b.thisEnd) return 'this_month';
  if (dueDate < b.nextEnd) return 'next_month';
  return 'later';
}

export function matchesBorrowFilter(b: BorrowItem, f: BorrowFilter, now: number): boolean {
  return f === 'all' || dueBucket(b.dueDate, now) === f;
}

export interface BorrowSummary {
  /** Total still unpaid on active entries. */
  unpaid: Paise;
  /** Left on entries due by the end of this month (overdue included), as on Home. */
  dueThisMonth: Paise;
  /** Left on entries due next month. */
  nextMonth: Paise;
  /** Original amounts of every settled entry. */
  settled: Paise;
  /** Distinct people with something still open. */
  people: number;
}

export function borrowSummary(list: readonly BorrowItem[], now: number): BorrowSummary {
  const b = bounds(now);
  const s: BorrowSummary = { unpaid: 0, dueThisMonth: 0, nextMonth: 0, settled: 0, people: 0 };
  const people = new Set<string>();
  for (const x of list) {
    if (x.status === 'settled') {
      s.settled += x.amount;
      continue;
    }
    const left = amountLeft(x);
    s.unpaid += left;
    if (left > 0) people.add(x.person.trim().toLowerCase());
    if (x.dueDate !== null && x.dueDate < b.thisEnd) s.dueThisMonth += left;
    else if (x.dueDate !== null && x.dueDate < b.nextEnd) s.nextMonth += left;
  }
  s.people = people.size;
  return s;
}

/** Active list order: overdue first, then the earliest due date, then the oldest entry. */
export function sortActive(list: readonly BorrowItem[]): BorrowItem[] {
  return [...list].sort(
    (a, b) =>
      (a.dueDate ?? Number.MAX_SAFE_INTEGER) - (b.dueDate ?? Number.MAX_SAFE_INTEGER) ||
      a.borrowedOn - b.borrowedOn ||
      a.id - b.id,
  );
}

/** "Karthik S" → "KS", "Priya (cousin)" → "PC" (letters and digits only). */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ''))
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

/* ---------------- 5B · Add ---------------- */

export interface BorrowForm {
  direction: Direction;
  person: string;
  amount: string;
  borrowedOn: number;
  plan: BorrowPlan;
  dueDay: number | null;
  receivedVia: Method;
  note: string;
}

export type BorrowFormError = AmountError | 'person' | 'dueDay';

export interface ValidBorrow {
  direction: Direction;
  person: string;
  amount: Paise;
  borrowedOn: number;
  dueDate: number;
  plan: BorrowPlan;
  receivedVia: Method;
  note: string | null;
}

export function validateBorrowForm(
  f: BorrowForm,
  now: number,
): { ok: true; value: ValidBorrow } | { ok: false; error: BorrowFormError } {
  const amt = parseAmountInput(f.amount);
  if (!amt.ok) return { ok: false, error: amt.error };
  const person = f.person.trim().replace(/\s+/g, ' ').slice(0, LENDER_MAX);
  if (!person) return { ok: false, error: 'person' };
  if (f.plan === 'custom' && !f.dueDay) return { ok: false, error: 'dueDay' };
  return {
    ok: true,
    value: {
      direction: f.direction,
      person,
      amount: amt.paise,
      borrowedOn: f.borrowedOn,
      dueDate: borrowDueDate(f.plan, f.dueDay, now),
      plan: f.plan,
      receivedVia: f.receivedVia,
      note: f.note.trim().slice(0, NOTE_MAX) || null,
    },
  };
}

export interface PersonHistory {
  person: string;
  entries: number;
  lastOn: number;
  /** Every entry for this person is settled. */
  allSettled: boolean;
}

/** Name suggestions: past people whose name contains what is typed, most recent first, max 3. */
export function personSuggestions(
  history: readonly PersonHistory[],
  typed: string,
  max = 3,
): PersonHistory[] {
  const q = typed.trim().toLowerCase();
  if (!q) return [];
  return history
    .filter((h) => h.person.toLowerCase().includes(q) && h.person.toLowerCase() !== q)
    .sort((a, b) => {
      const ap = a.person.toLowerCase().startsWith(q) ? 0 : 1;
      const bp = b.person.toLowerCase().startsWith(q) ? 0 : 1;
      return ap - bp || b.lastOn - a.lastOn;
    })
    .slice(0, max);
}

/* ---------------- 5C · Pay / close ---------------- */

export type PayChoice = 'full' | 'half' | 'custom';
export type PayError = AmountError | 'tooMuch';

/** Half rounds up to whole paise so two halves always close the entry. */
export function halfOf(left: Paise): Paise {
  return Math.ceil(left / 2);
}

export function payAmount(
  choice: PayChoice,
  left: Paise,
  custom: string,
): { ok: true; paise: Paise } | { ok: false; error: PayError } {
  if (choice === 'full') return left > 0 ? { ok: true, paise: left } : { ok: false, error: 'zero' };
  if (choice === 'half')
    return left > 0 ? { ok: true, paise: halfOf(left) } : { ok: false, error: 'zero' };
  const r = parseAmountInput(custom);
  if (!r.ok) return r;
  if (r.paise > left) return { ok: false, error: 'tooMuch' };
  return r;
}

export interface DebitCandidate {
  id: number;
  amount: Paise;
  occurredAt: number;
  merchant: string | null;
  accountId: number | null;
}

/** First name-ish word of the person, for "name in payee" matching ("Karthik S" → "karthik"). */
function nameKey(person: string): string {
  const words = person
    .toLowerCase()
    .replace(/[^\p{L}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  return words[0] ?? '';
}

/**
 * Bank debits to offer for a repayment, best match first:
 * same amount and the name in the payee, then same amount, then the name, then newest.
 * `best` is set only when the amount matches.
 */
export function rankDebits<T extends DebitCandidate>(
  list: readonly T[],
  amount: Paise | null,
  person: string,
): (T & { best: boolean })[] {
  const key = nameKey(person);
  const score = (d: T) =>
    (amount !== null && d.amount === amount ? 2 : 0) +
    (key && (d.merchant ?? '').toLowerCase().includes(key) ? 1 : 0);
  const ranked = [...list].sort((a, b) => score(b) - score(a) || b.occurredAt - a.occurredAt);
  return ranked.map((d, i) => ({
    ...d,
    best: i === 0 && amount !== null && d.amount === amount,
  }));
}

/** What a payment does: the new paid total, and whether the entry is now settled. */
export function applyPayment(
  b: Pick<BorrowItem, 'amount' | 'paid'>,
  pay: Paise,
): { paid: Paise; settled: boolean } {
  const paid = b.paid + pay;
  return { paid, settled: paid >= b.amount };
}
