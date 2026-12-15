/**
 * SMS text → parsed fields (brief §6, steps 3–4). Pure and synchronous: no DB, no clock.
 * One generic reader with bank-format-aware patterns rather than a regex per message, so new
 * wordings mostly still parse. Anything uncertain is left null and the row goes to review.
 * The message body is never returned or stored; only the extracted fields are.
 */
import { istStartOfDay } from '@/domain/dates';
import type { Paise } from '@/domain/money';

export type Direction = 'debit' | 'credit';
export type SmsMode = 'UPI' | 'IMPS' | 'NEFT' | 'RTGS' | 'Card' | 'ATM' | 'NetBanking' | 'Cheque' | 'Auto-debit';

export type JunkReason = 'otp' | 'promo' | 'balance' | 'failed' | 'reminder' | 'card_payment_received';

export interface ParsedSms {
  direction: Direction;
  amount: Paise;
  /** Masked 4-digit groups in the order they appear (account, card, payee…). */
  digits: string[];
  mode: SmsMode | null;
  ref: string | null;
  merchant: string | null;
  /** Date (and maybe time) written in the message, IST. */
  bodyTime: BodyTime | null;
  /** The text talks about a credit card. */
  mentionsCard: boolean;
  /** The text is a debit card (bank account) spend. */
  debitCard: boolean;
  cardBill: boolean;
  selfTransfer: boolean;
  salary: boolean;
  refund: boolean;
}

export interface BodyTime {
  at: number;
  /** false = only a date was written (at = 12:00 IST that day). */
  hasTime: boolean;
}

export type ParseResult = { ok: true; value: ParsedSms } | { ok: false; reason: JunkReason | 'no_amount' | 'no_direction' };

const lc = (s: string) => s.toLowerCase();

/* ---------------- junk ---------------- */

const OTP = /\b(otp|one[\s-]*time[\s-]*pass(word|code)?|verification code|security code|do not share (it|this)|never share (your|the) (otp|code))\b/i;
const PROMO =
  /\b(offer|offers|cashback up ?to|win |won |congratulations|pre[\s-]?approved|eligible for|apply now|click (here|the link)|limited period|discount|voucher|lucky|reward points? (worth|of)|upgrade your|loan of up ?to|instant loan|kyc (update|pending)|insurance cover)\b/i;
const FAILED = /\b(failed|declined|unsuccessful|could not be processed|was not successful|rejected|insufficient (funds|balance))\b/i;
const REMINDER =
  /\b(is due (on|by)|due date|payment due|total amount due|minimum amount due|min\.? amt due|statement (is )?generated|bill (is )?generated|e-?statement|will be debited|scheduled|request(ed)? (money|payment)|has requested)\b/i;
const CARD_PAYMENT_IN =
  /\b(payment (of|for) (rs|inr|₹).{0,30}?\b(received|credited)\b.{0,60}\bcard\b|(received|credited) (your )?payment .*\bcard\b|thank you for (your )?payment|payment received (towards|on|for) (your )?(credit )?card)/i;
const BALANCE_ONLY = /\b(available balance|avl\.? ?bal|avbl bal|balance (in|of) (your )?a\/?c|a\/c balance|bal(ance)? as on)\b/i;

/* ---------------- amount ---------------- */

const AMOUNT = /(?:rs\.?|inr|₹)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/gi;
const NOT_AMOUNT_BEFORE = /(avl\.?|avbl|available|bal(ance)?|limit|outstanding|total due|min(imum)?(\s+amt|\s+amount)?\s+due|cr\.? lim)\s*(bal(ance)?)?\s*(is|:|-|of)?\s*$/i;

export function toPaise(s: string): Paise | null {
  const clean = s.replace(/,/g, '');
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(clean);
  if (!m) return null;
  const rupees = Number(m[1]);
  const p = rupees * 100 + Number((m[2] ?? '').padEnd(2, '0') || 0);
  return Number.isSafeInteger(p) && p > 0 && p < 1_000_000_000_00 ? p : null;
}

export function findAmount(body: string): Paise | null {
  for (const m of body.matchAll(AMOUNT)) {
    const before = body.slice(Math.max(0, (m.index ?? 0) - 28), m.index ?? 0);
    if (NOT_AMOUNT_BEFORE.test(before)) continue;
    const p = toPaise(m[1]!);
    if (p !== null) return p;
  }
  // SBI style without a currency: "debited by 420.0", "credited by 500".
  const bare = /\b(?:debited|credited)\s+(?:by|with|for)\s+([0-9][0-9,]*(?:\.[0-9]{1,2})?)\b/i.exec(body);
  return bare ? toPaise(bare[1]!) : null;
}

/* ---------------- direction ---------------- */

const DEBIT = /\b(debited|debit(ed)? (of|for|by)|spent|sent|paid|withdrawn|withdrawal|purchase|transferred to|txn of|transaction of|used (for|at)|thank you for using|deducted|dr\.?(?= |$)|charged)\b/i;
const CREDIT = /\b(credited|credit(ed)? (of|to|by)|received|deposited|refund(ed)?|reversed|reversal|cashback|cr\.?(?= |$)|added to)\b/i;

export function findDirection(body: string): Direction | null {
  const d = DEBIT.exec(body);
  const c = CREDIT.exec(body);
  if (d && !c) return 'debit';
  if (c && !d) return 'credit';
  if (!d || !c) return null;
  // Both: "debited from A/c X and credited to Y" → the first verb wins.
  return d.index <= c.index ? 'debit' : 'credit';
}

/* ---------------- digits, mode, ref ---------------- */

const MASKED = /(?:[x*•.]{2,}|\bending(?:\s+with)?\s*|\bno\.?\s*[x*]*|a\/c\s*(?:no\.?)?\s*[x*]*|\bac\s*[x*]*|card\s*(?:no\.?)?\s*[x*]*)\s*-?\s*(\d{4})\b/gi;

/** ICICI writes only 3 digits after the mask ("Acct XX123"). Only after an x / * run. */
const MASKED3 = /[x*•]{2,}\s*-?\s*(\d{3})\b/gi;

/**
 * Masked account / card digits in the order the SMS mentions them: 4 digits, or 3 after a
 * mask (ICICI). A 3-digit group matches an account whose last 4 end with it.
 */
export function findDigits(body: string): string[] {
  const found: { at: number; d: string }[] = [];
  for (const m of body.matchAll(MASKED)) found.push({ at: m.index ?? 0, d: m[1]! });
  for (const m of body.matchAll(MASKED3)) found.push({ at: m.index ?? 0, d: m[1]! });
  const out: string[] = [];
  for (const { d } of found.sort((a, b) => a.at - b.at)) if (!out.includes(d)) out.push(d);
  return out;
}

/**
 * Saved digits vs. digits in an SMS. Saved "4123" matches "4123", or "123" from a 3-digit
 * bank. Saved "X123" (the user only knows 3) matches "123", or a 4-digit "…123".
 * `exact`: only the same digits ("4123" = "4123", "X123" = "123"); classify tries exact first.
 */
export function digitsMatch(last4: string | null, d: string, exact = false): boolean {
  if (!last4) return false;
  const saved = last4.startsWith('X') ? last4.slice(1) : last4;
  if (saved === d) return true;
  if (exact) return false;
  return saved.length === 4 ? d.length === 3 && saved.endsWith(d) : d.length === 4 && d.endsWith(saved);
}

export function findMode(body: string): SmsMode | null {
  const b = body;
  if (/\bupi\b|@[a-z]{2,}/i.test(b) && /\bupi\b|vpa|@ok|@ybl|@paytm|@ibl|@axl|@upi/i.test(b)) return 'UPI';
  if (/\bimps\b/i.test(b)) return 'IMPS';
  if (/\bneft\b/i.test(b)) return 'NEFT';
  if (/\brtgs\b/i.test(b)) return 'RTGS';
  if (/\batm\b|cash withdrawal/i.test(b)) return 'ATM';
  if (/\b(nach|ecs|auto[\s-]?debit|mandate|si\b|standing instruction)/i.test(b)) return 'Auto-debit';
  if (/\bcheque|\bchq\b/i.test(b)) return 'Cheque';
  if (/\bnet\s?banking|\bnetbanking|\binb\b/i.test(b)) return 'NetBanking';
  if (/\bcard\b|\bpos\b/i.test(b)) return 'Card';
  return null;
}

const REF =
  /\b(?:upi(?:\s*ref(?:\.|erence)?(?:\s*no)?)?|ref(?:\.|erence)?\s*(?:no\.?|number|id)?|utr(?:\s*no\.?)?|txn\s*(?:id|no\.?|ref)|transaction\s*(?:id|ref(?:erence)?)|imps\s*ref(?:\s*no)?|rrn|auth(?:orization)?\s*code)\s*[:.#-]?\s*([A-Za-z0-9]{6,22})\b/i;

export function findRef(body: string): string | null {
  // Axis style: "UPI/P2M/634511112222/NETFLIX".
  const slash = /\bUPI\/(?:P2[MA]\/|DR\/|CR\/)?(\d{9,16})\b/i.exec(body);
  if (slash) return slash[1]!;
  const m = REF.exec(body);
  if (!m) return null;
  const r = m[1]!.toUpperCase();
  // Must hold at least one digit: "Ref No ON" etc. are words, not references.
  return /\d/.test(r) ? r : null;
}

/* ---------------- merchant ---------------- */

const STOP =
  /\s+(?:on|at|ref|refno|upi|via|avl|avbl|bal|info|dated|thru|through|txn|from|using|if|not|call|for|-|\.|,|\()(?:\b|$)[\s\S]*$/i;
const NOT_NAME = /^(your|the|a\/c|ac|acct|account|card|bank|self|you|xx\d*|neft|imps|upi|rtgs|ist|vpa)$/i;

function cleanMerchant(s: string): string | null {
  let m = s
    .replace(STOP, '')
    .replace(/[.,;:]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (NOT_NAME.test(m) || /^(rs|inr)\.?\s*\d|^\d/i.test(m) || /^(a\/c|ac |account|your|card|bank|xx)/i.test(m)) {
    return null;
  }
  m = m.slice(0, 40);
  return m.length >= 2 ? m : null;
}

const NAME = "([A-Za-z][A-Za-z0-9 &.'*_-]{1,40})";
const DEBIT_NAMES: RegExp[] = [
  /\bUPI\/(?:P2[MA]\/|DR\/)?(?:\d+\/)?([A-Za-z][A-Za-z0-9 &.'_-]{1,40})/g,
  /\bInfo[:-]?\s*(?:[A-Z0-9]+\/)*([A-Za-z][A-Za-z0-9 &.'-]{1,40})/g,
  new RegExp(`\\b(?:at|@)\\s+${NAME}`, 'gi'),
  /;\s*([A-Za-z][A-Za-z0-9 &.'_-]{1,40}?)\s+credited\b/g,
  new RegExp(`\\bto\\s+(?:VPA\\s+)?${NAME}`, 'gi'),
  /\bon\s+([A-Z][A-Z0-9*&.'_-]+(?:\s[A-Z0-9][A-Z0-9*&.'_-]+)*)/g,
  /\bIST\s+([A-Z][A-Z0-9*&.'_-]+(?:\s[A-Z0-9][A-Z0-9*&.'_-]+)*)/g,
  new RegExp(`\\btowards\\s+${NAME}`, 'gi'),
];
const CREDIT_NAMES: RegExp[] = [
  new RegExp(`\\b(?:from|by)\\s+(?:VPA\\s+)?${NAME}`, 'gi'),
  /\bInfo[:-]?\s*(?:[A-Z0-9]+\/)*([A-Za-z][A-Za-z0-9 &.'-]{1,40})/g,
];

export function findMerchant(body: string, dir: Direction): string | null {
  const vpaM = /\b([a-z0-9][a-z0-9._-]{1,40}@[a-z]{2,15})\b/i.exec(body);
  const vpa = vpaM ? vpaM[1]!.toLowerCase() : null;
  for (const p of dir === 'debit' ? DEBIT_NAMES : CREDIT_NAMES) {
    for (const m of body.matchAll(p)) {
      const name = cleanMerchant(m[1]!);
      if (!name) continue;
      // "to rahul.m@okaxis": the name stops at "@", so use the whole VPA.
      if (vpa && vpa.startsWith(name.toLowerCase())) return vpa;
      return name;
    }
  }
  return vpa;
}

/* ---------------- date in the text ---------------- */

const MON: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

/** Date (and time if present) written in the SMS, as IST epoch ms. null if none. */
export function findBodyTime(body: string): BodyTime | null {
  let y = 0;
  let mo = 0;
  let d = 0;
  let m = /\b(\d{1,2})[-/ ]?([A-Za-z]{3,4})[-/ ,]*(\d{2,4})\b/.exec(body);
  if (m && MON[lc(m[2]!)]) {
    d = Number(m[1]);
    mo = MON[lc(m[2]!)]!;
    y = Number(m[3]);
  } else if ((m = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(body))) {
    y = Number(m[1]);
    mo = Number(m[2]);
    d = Number(m[3]);
  } else if ((m = /\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/.exec(body))) {
    d = Number(m[1]);
    mo = Number(m[2]);
    y = Number(m[3]);
  } else return null;
  if (y < 100) y += 2000;
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return null;
  // Not "-05:14" (the day of 2026-12-05:14:22): a time is not glued to a date with a hyphen.
  const t = /(?:^|[^\d-])(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?\b/i.exec(body);
  let h = 12;
  let min = 0;
  if (t) {
    h = Number(t[1]);
    min = Number(t[2]);
    const ap = t[4]?.toLowerCase();
    if (ap === 'pm' && h < 12) h += 12;
    if (ap === 'am' && h === 12) h = 0;
    if (h > 23 || min > 59) {
      h = 12;
      min = 0;
    }
  }
  return { at: istStartOfDay(y, mo, d) + h * 3_600_000 + min * 60_000, hasTime: t !== null };
}

/* ---------------- whole message ---------------- */

const SURE_REMINDER = /\b(will be (debited|charged|deducted)|has requested|request(ed)? (money|payment))\b/i;

export function junkReason(body: string): JunkReason | null {
  if (OTP.test(body)) return 'otp';
  if (SURE_REMINDER.test(body)) return 'reminder';
  if (FAILED.test(body)) return 'failed';
  if (CARD_PAYMENT_IN.test(body)) return 'card_payment_received';
  if (REMINDER.test(body) && !/\b(debited|credited|spent)\b/i.test(body)) return 'reminder';
  if (PROMO.test(body) && !/\b(debited|credited|spent|withdrawn)\b/i.test(body)) return 'promo';
  if (BALANCE_ONLY.test(body) && !DEBIT.test(body) && !CREDIT.test(body)) return 'balance';
  return null;
}

export function parseSms(body: string): ParseResult {
  const text = body.replace(/\s+/g, ' ').trim();
  const junk = junkReason(text);
  if (junk) return { ok: false, reason: junk };
  const amount = findAmount(text);
  if (amount === null) return { ok: false, reason: 'no_amount' };
  const direction = findDirection(text);
  if (direction === null) return { ok: false, reason: 'no_direction' };
  const l = lc(text);
  return {
    ok: true,
    value: {
      direction,
      amount,
      digits: findDigits(text),
      mode: findMode(text),
      ref: findRef(text),
      merchant: findMerchant(text, direction),
      bodyTime: findBodyTime(text),
      mentionsCard: /credit card|\bcc\b|card (ending|no|xx|\*)|on (your )?card|card [x*]+\d{4}/i.test(text) && !/debit card/i.test(text),
      debitCard: /debit card/i.test(text),
      cardBill:
        direction === 'debit' &&
        /credit card|\bcc\b|\bcard\b/i.test(text) &&
        /\b(bill|payment|pymt|pmt|repayment|dues?)\b/i.test(text),
      selfTransfer: /\b(to self|own account|self transfer|to your (own )?a\/c)\b/i.test(text),
      salary: direction === 'credit' && /\b(salary|sal\b|payroll|sal cr)/i.test(l),
      refund: direction === 'credit' && /\b(refund|reversal|reversed|cashback)\b/i.test(l),
    },
  };
}
