/**
 * Ledger smart search: plain words → filters, fully offline (no AI model, no network).
 * "swiggy 1 oct to 15 oct above 300", "petrol october", "where do i put gym fees".
 *
 * Reads, in this order: "where do I put…", date ranges and dates, amounts, card bill /
 * transfer / review, accounts, categories (your names first, then built-in words), shop
 * names (searched as text, category offered as a hint), spent / received. Anything left is
 * a plain text search, as before.
 * Each understood part keeps the character spans it came from, so a chip can be removed
 * by cutting those characters out of the search text.
 */
import { addMonthsYM, daysInMonth, istParts, istStartOfDay, type Range } from './dates';
import {
  filterRows,
  matchesSearch,
  type AccountRef,
  type CategoryRef,
  type LedgerFilter,
  type LedgerRow,
  type TypeFilter,
} from './ledger';
import type { Paise } from './money';
import { BRAND_WORDS, CATEGORY_FILLER, CATEGORY_WORDS, STOP_WORDS } from './searchWords';

export type SmartPartKind = 'where' | 'category' | 'type' | 'account' | 'date' | 'amount' | 'review' | 'text';

export interface SmartPart {
  kind: SmartPartKind;
  /** Chip text. Amount chips are labelled by the screen (the privacy mask applies). */
  label: string;
  spans: [number, number][];
  min?: Paise | null;
  max?: Paise | null;
}

export interface SmartContext {
  categories: readonly CategoryRef[];
  accounts: readonly AccountRef[];
  /** Merchant rules (Profile → Rules): keyword → category. */
  rules: readonly { keyword: string; categoryId: number }[];
  now: number;
}

export interface SmartQuery {
  categoryId: number | null;
  type: TypeFilter;
  accountId: number | null;
  range: Range | null;
  rangeLabel: string | null;
  min: Paise | null;
  max: Paise | null;
  review: boolean;
  /** Words still searched as text; every word must match. */
  words: string[];
  /** "where do I put …" was asked. */
  where: boolean;
  /** Category to offer: from the question, or the usual category of a shop name. */
  hint: number | null;
  parts: SmartPart[];
}

export const EMPTY_SMART: SmartQuery = {
  categoryId: null,
  type: 'all',
  accountId: null,
  range: null,
  rangeLabel: null,
  min: null,
  max: null,
  review: false,
  words: [],
  where: false,
  hint: null,
  parts: [],
};

/* ---------------- text scanning ---------------- */

class Scanner {
  readonly low: string;
  private used: boolean[];
  constructor(q: string) {
    this.low = q.toLowerCase();
    this.used = Array.from({ length: this.low.length }, () => false);
  }
  free(a: number, b: number): boolean {
    for (let i = a; i < b; i++) if (this.used[i]) return false;
    return true;
  }
  claim(a: number, b: number): [number, number] {
    for (let i = a; i < b; i++) this.used[i] = true;
    return [a, b];
  }
  /**
   * Runs a global regex; `fn` is called for each match on free text and returns true to
   * claim it. Leading spaces of a match are not claimed.
   */
  each(re: RegExp, fn: (m: RegExpExecArray, span: [number, number]) => boolean): void {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(this.low))) {
      if (m[0].length === 0) {
        re.lastIndex++;
        continue;
      }
      const lead = m[0].length - m[0].trimStart().length;
      const a = m.index + lead;
      const b = m.index + m[0].trimEnd().length;
      if (b > a && this.free(a, b) && fn(m, [a, b])) this.claim(a, b);
    }
  }
  /** Unclaimed words with their spans. */
  leftovers(): { word: string; span: [number, number] }[] {
    const out: { word: string; span: [number, number] }[] = [];
    const re = /[^\s,;!?()"']+/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(this.low))) {
      const a = m.index;
      const b = a + m[0].length;
      if (!this.free(a, b)) continue;
      const word = m[0].replace(/^[.:-]+|[.:-]+$/g, '');
      if (word) out.push({ word, span: [a, b] });
    }
    return out;
  }
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Whole word or phrase, optional plural "s". */
const phraseRe = (p: string) => new RegExp(`\\b${esc(p).replace(/\s+/g, '\\s+')}s?\\b`, 'g');

/* ---------------- dates ---------------- */

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MON_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const MONTH =
  '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\b';
const ORD = '(?:st|nd|rd|th)?';
const DAY = `\\d{1,2}(?!\\d)${ORD}`;
/** One date: "1 oct", "1st of october 2025", "oct 1", "1/10", "1-10-2026", "october", "oct 2025". */
const DATE = `(?:${DAY}\\s*(?:of\\s+)?${MONTH}(?:\\s*,?\\s*\\d{4})?|${MONTH}\\s+${DAY}(?:\\s*,?\\s*\\d{4})?|\\d{1,2}[/-]\\d{1,2}(?:[/-]\\d{2,4})?(?![\\d.a-z])|${MONTH}(?:\\s+\\d{4})?)`;

interface DatePiece {
  d?: number;
  m?: number;
  y?: number;
}

function monthNum(s: string): number {
  return MON.findIndex((x) => s.startsWith(x.toLowerCase())) + 1;
}

function fullYear(y: string | undefined): number | undefined {
  if (!y) return undefined;
  const n = Number(y);
  return y.length <= 2 ? 2000 + n : n;
}

/** Reads one DATE (or a bare day, for "1 to 15 oct"). */
export function readDate(text: string): DatePiece | null {
  const s = text.trim();
  let m = new RegExp(`^(\\d{1,2})${ORD}\\s*(?:of\\s+)?(${MONTH})(?:\\s*,?\\s*(\\d{4}))?$`).exec(s);
  if (m) return { d: Number(m[1]), m: monthNum(m[2]!), y: fullYear(m[3]) };
  m = new RegExp(`^(${MONTH})\\s+(\\d{1,2})${ORD}(?:\\s*,?\\s*(\\d{4}))?$`).exec(s);
  if (m) return { d: Number(m[2]), m: monthNum(m[1]!), y: fullYear(m[3]) };
  m = /^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?$/.exec(s);
  if (m) return { d: Number(m[1]), m: Number(m[2]), y: fullYear(m[3]) };
  m = new RegExp(`^(${MONTH})(?:\\s+(\\d{4}))?$`).exec(s);
  if (m) return { m: monthNum(m[1]!), y: fullYear(m[2]) };
  m = new RegExp(`^(\\d{1,2})${ORD}$`).exec(s);
  if (m) return { d: Number(m[1]) };
  return null;
}

const valid = (y: number, m: number, d?: number) =>
  m >= 1 && m <= 12 && (d === undefined || (d >= 1 && d <= daysInMonth(y, m)));

const startOf = (y: number, m: number, d = 1) => istStartOfDay(y, m, d);

function dayLabel(y: number, m: number, d: number, curY: number): string {
  return `${d} ${MON[m - 1]}${y !== curY ? ` ${y}` : ''}`;
}

interface DateHit {
  range: Range;
  label: string;
}

/** A single date or month; a missing year means the most recent one (not in the future). */
function singleDate(p: DatePiece, now: number): DateHit | null {
  const cur = istParts(now);
  if (p.m === undefined) return null;
  if (p.d === undefined) {
    const y = p.y ?? (p.m > cur.m ? cur.y - 1 : cur.y);
    if (!valid(y, p.m)) return null;
    const n = addMonthsYM(y, p.m, 1);
    return { range: { start: startOf(y, p.m), end: startOf(n.y, n.m) }, label: `${MON_LONG[p.m - 1]} ${y}` };
  }
  let y = p.y ?? cur.y;
  if (p.y === undefined && startOf(y, p.m, p.d) > startOf(cur.y, cur.m, cur.d)) y -= 1;
  if (!valid(y, p.m, p.d)) return null;
  return { range: { start: startOf(y, p.m, p.d), end: startOf(y, p.m, p.d + 1) }, label: dayLabel(y, p.m, p.d, cur.y) };
}

/** "1 oct to 15 nov", "1 to 15 oct", "oct to dec", "5/10 - 20/11/2026". */
function dateRange(a: DatePiece, b: DatePiece, now: number): DateHit | null {
  const cur = istParts(now);
  if (b.m === undefined) return null;
  // The end: most recent if no year.
  let yB = b.y ?? cur.y;
  if (b.y === undefined && startOf(yB, b.m, b.d ?? 1) > startOf(cur.y, cur.m, cur.d)) yB -= 1;
  const mA = a.m ?? b.m;
  let yA = a.y ?? yB;
  if (a.y === undefined && startOf(yA, mA, a.d ?? 1) > startOf(yB, b.m, b.d ?? 1)) yA -= 1;
  if (!valid(yA, mA, a.d) || !valid(yB, b.m, b.d)) return null;
  const start = startOf(yA, mA, a.d ?? 1);
  const nb = addMonthsYM(yB, b.m, 1);
  const end = b.d !== undefined ? startOf(yB, b.m, b.d + 1) : startOf(nb.y, nb.m);
  if (end <= start) return null;
  const left = a.d !== undefined ? dayLabel(yA, mA, a.d, cur.y) : `${MON[mA - 1]}${yA !== cur.y ? ` ${yA}` : ''}`;
  const right = b.d !== undefined ? dayLabel(yB, b.m, b.d, cur.y) : `${MON[b.m - 1]}${yB !== cur.y ? ` ${yB}` : ''}`;
  return { range: { start, end }, label: `${left} – ${right}` };
}

/** today, yesterday, this/last week|month|year, last N days|weeks|months. */
function relative(kind: string, n: number | null, now: number): DateHit | null {
  const p = istParts(now);
  const tomorrow = startOf(p.y, p.m, p.d + 1);
  const today = startOf(p.y, p.m, p.d);
  const dow = (new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay() + 6) % 7; // Monday = 0
  switch (kind) {
    case 'today':
      return { range: { start: today, end: tomorrow }, label: 'Today' };
    case 'yesterday':
      return { range: { start: startOf(p.y, p.m, p.d - 1), end: today }, label: 'Yesterday' };
    case 'this week':
      return { range: { start: startOf(p.y, p.m, p.d - dow), end: tomorrow }, label: 'This week' };
    case 'last week':
      return {
        range: { start: startOf(p.y, p.m, p.d - dow - 7), end: startOf(p.y, p.m, p.d - dow) },
        label: 'Last week',
      };
    case 'this month':
      return { range: { start: startOf(p.y, p.m), end: tomorrow }, label: 'This month' };
    case 'last month': {
      const l = addMonthsYM(p.y, p.m, -1);
      return { range: { start: startOf(l.y, l.m), end: startOf(p.y, p.m) }, label: 'Last month' };
    }
    case 'this year':
      return { range: { start: startOf(p.y, 1), end: tomorrow }, label: `This year` };
    case 'last year':
      return { range: { start: startOf(p.y - 1, 1), end: startOf(p.y, 1) }, label: `${p.y - 1}` };
    case 'days':
    case 'weeks':
    case 'months': {
      if (!n || n < 1) return null;
      let start: number;
      if (kind === 'months') {
        const s = addMonthsYM(p.y, p.m, -n);
        start = startOf(s.y, s.m, Math.min(p.d, daysInMonth(s.y, s.m)));
      } else start = startOf(p.y, p.m, p.d - (kind === 'days' ? n - 1 : n * 7 - 1));
      return { range: { start, end: tomorrow }, label: `Last ${n} ${n === 1 ? kind.slice(0, -1) : kind}` };
    }
    default:
      return null;
  }
}

/* ---------------- amounts ---------------- */

const AMT = '(?:₹|rs\\.?|inr)?\\s*(\\d+(?:,\\d+)*(?:\\.\\d+)?)\\s*(k|thousand|l|lakhs?|lacs?)?(?![a-z0-9])';

function toPaise(num: string, unit: string | undefined): Paise | null {
  const v = Number(num.replace(/,/g, ''));
  if (!Number.isFinite(v)) return null;
  const mult = !unit ? 1 : unit === 'k' || unit === 'thousand' ? 1000 : 100_000;
  return Math.round(v * mult * 100);
}

/* ---------------- the reader ---------------- */

export function parseSmartQuery(q: string, ctx: SmartContext): SmartQuery {
  if (!q.trim()) return EMPTY_SMART;
  const s = new Scanner(q);
  const out: SmartQuery = { ...EMPTY_SMART, parts: [] };
  const cur = istParts(ctx.now);
  const add = (p: SmartPart) => out.parts.push(p);

  // 1. "where do I put …", "which category for …"
  s.each(
    /\b(?:where\s+(?:do|does|should|can|will|to|would)\s+(?:i\s+|it\s+|this\s+|we\s+|they\s+)?(?:put|add|keep|file|go|enter|log|record)|(?:which|what)\s+category(?:\s+(?:for|is|does|do))?|category\s+for)\b/g,
    (_m, span) => {
      out.where = true;
      add({ kind: 'where', label: '', spans: [span] });
      return true;
    },
  );

  // 2. Dates: ranges, then relative words, then a single date.
  const setDate = (hit: DateHit | null, span: [number, number]): boolean => {
    if (!hit || out.range) return false;
    out.range = hit.range;
    out.rangeLabel = hit.label;
    add({ kind: 'date', label: hit.label, spans: [span] });
    return true;
  };
  s.each(
    new RegExp(`\\b(?:from\\s+|between\\s+)?(${DATE}|${DAY})\\s*(?:to|till|until|upto|-|–|and)\\s*(${DATE})`, 'g'),
    (m, span) => {
      const a = readDate(m[1]!);
      const b = readDate(m[2]!);
      return !!a && !!b && setDate(dateRange(a, b, ctx.now), span);
    },
  );
  s.each(/\b(today|yesterday|(?:this|last|previous|past)\s+(?:week|month|year))\b/g, (m, span) =>
    setDate(relative(m[1]!.replace(/^(?:previous|past)/, 'last').replace(/\s+/g, ' '), null, ctx.now), span),
  );
  s.each(/\b(?:last|past|previous)\s+(\d{1,3})\s+(day|week|month)s?\b/g, (m, span) =>
    setDate(relative(`${m[2]}s`, Number(m[1]), ctx.now), span),
  );
  s.each(new RegExp(`\\b(?:on\\s+|in\\s+)?(${DATE})`, 'g'), (m, span) => {
    const p = readDate(m[1]!);
    return !!p && setDate(singleDate(p, ctx.now), span);
  });

  // 3. Amounts.
  const setAmount = (min: Paise | null, max: Paise | null, span: [number, number]): boolean => {
    if (min === null && max === null) return false;
    if (min !== null) out.min = min;
    if (max !== null) out.max = max;
    add({ kind: 'amount', label: '', spans: [span], min, max });
    return true;
  };
  s.each(new RegExp(`\\bbetween\\s+${AMT}\\s+and\\s+${AMT}`, 'g'), (m, span) => {
    const a = toPaise(m[1]!, m[2]);
    const b = toPaise(m[3]!, m[4]);
    return a !== null && b !== null && setAmount(Math.min(a, b), Math.max(a, b), span);
  });
  s.each(
    new RegExp(`(?:\\b(?:above|over|more\\s+than|greater\\s+than|at\\s*least|min(?:imum)?)\\s+|>=?\\s*)${AMT}`, 'g'),
    (m, span) => setAmount(toPaise(m[1]!, m[2]), null, span),
  );
  s.each(
    new RegExp(`(?:\\b(?:below|under|less\\s+than|up\\s*to|within|max(?:imum)?)\\s+|<=?\\s*)${AMT}`, 'g'),
    (m, span) => setAmount(null, toPaise(m[1]!, m[2]), span),
  );

  // 4. Card bill, transfers, review.
  const setType = (t: TypeFilter, label: string, span: [number, number]): boolean => {
    if (out.type !== 'all') return true;
    out.type = t;
    add({ kind: 'type', label, spans: [span] });
    return true;
  };
  s.each(/\b(?:credit\s+card|card|cc)\s+bills?\b/g, (_m, span) => setType('bill', 'Card bill', span));
  s.each(/\bself[\s-]?transfers?\b|\btransfer(?:s|red)?\b/g, (_m, span) => setType('self', 'Self-transfer', span));
  s.each(/\b(?:needs?\s+|to\s+)?review\b|\bunreviewed\b/g, (_m, span) => {
    if (!out.review) add({ kind: 'review', label: 'Needs review', spans: [span] });
    out.review = true;
    return true;
  });

  // 5. Accounts: nickname, or its digits ("4821", "x888").
  const accs = [...ctx.accounts].sort((a, b) => b.nickname.length - a.nickname.length);
  const setAccount = (a: AccountRef, span: [number, number]): boolean => {
    if (out.accountId !== null) return true;
    out.accountId = a.id;
    add({ kind: 'account', label: a.last4 ? `${a.nickname} ••${a.last4.replace(/^X/, '')}` : a.nickname, spans: [span] });
    return true;
  };
  for (const a of accs) {
    const nick = a.nickname.trim().toLowerCase();
    if (nick.length >= 2) s.each(new RegExp(`\\b${esc(nick).replace(/\s+/g, '\\s+')}\\b`, 'g'), (_m, span) => setAccount(a, span));
    const digits = a.last4?.replace(/^X/, '');
    if (digits) s.each(new RegExp(`(?:\\b[x*]+|\\b)${digits}\\b`, 'g'), (_m, span) => setAccount(a, span));
  }
  const cards = ctx.accounts.filter((a) => a.type === 'card');
  s.each(/\b(?:credit\s+)?cards?\b/g, (_m, span) => (cards.length === 1 ? setAccount(cards[0]!, span) : true));

  // A year needs a lead word ("in 2025"), so a plain "2025" stays an amount search.
  s.each(/\b(?:in|year|during)\s+(20\d{2})\b/g, (m, span) => {
    const y = Number(m[1]);
    if (y > cur.y) return false;
    return setDate({ range: { start: startOf(y, 1), end: startOf(y + 1, 1) }, label: String(y) }, span);
  });

  // 6. Categories: full names, then unique words of names, then built-in words.
  const byName = new Map(ctx.categories.map((c) => [c.name.toLowerCase(), c]));
  const wordOwners = new Map<string, CategoryRef[]>();
  for (const c of ctx.categories) {
    for (const w of c.name.toLowerCase().split(/[^a-z0-9]+/)) {
      if (w.length < 3 || w === 'and' || w === 'other' || w === 'the') continue;
      wordOwners.set(w, [...(wordOwners.get(w) ?? []), c]);
    }
  }
  const candidates: { phrase: string; cat: CategoryRef; rank: number }[] = [];
  for (const c of ctx.categories) {
    candidates.push({ phrase: c.name.toLowerCase().replace(/\s*\/\s*/g, ' '), cat: c, rank: 3 });
  }
  // A name word like "bills" or "fees" ranks last, so "food bills" means Food.
  for (const [w, owners] of wordOwners)
    if (owners.length === 1) candidates.push({ phrase: w, cat: owners[0]!, rank: CATEGORY_FILLER.has(w) ? 0 : 2 });
  for (const [w, name] of Object.entries(CATEGORY_WORDS)) {
    const c = byName.get(name.toLowerCase());
    if (c) candidates.push({ phrase: w, cat: c, rank: 1 });
  }
  candidates.sort((a, b) => b.rank - a.rank || b.phrase.length - a.phrase.length);
  for (const k of candidates) {
    s.each(phraseRe(k.phrase), (_m, span) => {
      if (out.categoryId === null) {
        out.categoryId = k.cat.id;
        add({ kind: 'category', label: k.cat.name, spans: [span] });
      }
      return true;
    });
  }

  // 7. Shop names (your rules first): searched as text, their category offered as a hint.
  const brands: { phrase: string; catId: number | null }[] = [
    ...ctx.rules.map((r) => ({ phrase: r.keyword.toLowerCase().trim(), catId: r.categoryId })),
    ...Object.entries(BRAND_WORDS).map(([w, name]) => ({ phrase: w, catId: byName.get(name.toLowerCase())?.id ?? null })),
  ].filter((b) => b.phrase.length >= 2);
  brands.sort((a, b) => b.phrase.length - a.phrase.length);
  const brandWords: { word: string; span: [number, number] }[] = [];
  for (const b of brands) {
    s.each(phraseRe(b.phrase), (m, span) => {
      brandWords.push({ word: m[0].trim(), span });
      if (out.hint === null) out.hint = b.catId;
      return true;
    });
  }

  // 8. Spent / received.
  s.each(/\b(?:spent|spend(?:s|ing)?|paid|debit(?:ed|s)?|outgoing|expenses?)\b/g, (_m, span) =>
    setType('debit', 'Spent', span),
  );
  s.each(/\b(?:received|receive|got|credit(?:ed|s)?|income|earned|incoming)\b/g, (_m, span) =>
    setType('credit', 'Received', span),
  );

  // 9. What is left: a text search, unless a category (or a question) already says it all.
  const category = out.categoryId !== null;
  const left = s
    .leftovers()
    .filter(
      (w) =>
        /[a-z0-9]/.test(w.word) &&
        !STOP_WORDS.has(w.word) &&
        w.word !== 'where' &&
        !(category && CATEGORY_FILLER.has(w.word)),
    );
  if (brandWords.length) {
    // A shop name narrows to that shop: the category becomes a hint, not a filter.
    if (category) {
      out.hint = out.hint ?? out.categoryId;
      out.categoryId = null;
      out.parts = out.parts.filter((p) => p.kind !== 'category');
    }
  }
  if (out.where && out.categoryId !== null) out.hint = out.categoryId;
  const textWords = [...brandWords, ...(out.where || out.categoryId !== null ? [] : left)];
  if (textWords.length) {
    textWords.sort((a, b) => a.span[0] - b.span[0]);
    out.words = textWords.map((w) => w.word);
    add({ kind: 'text', label: `“${out.words.join(' ')}”`, spans: textWords.map((w) => w.span) });
  }
  return out;
}

/** True when the search understood anything beyond plain text. */
export function isSmart(sq: SmartQuery): boolean {
  return sq.parts.some((p) => p.kind !== 'text');
}

/** The search text with one understood part cut out ("food october" − October → "food"). */
export function removePart(q: string, part: SmartPart): string {
  const spans = [...part.spans].sort((a, b) => b[0] - a[0]);
  let s = q;
  for (const [a, b] of spans) s = s.slice(0, a) + s.slice(b);
  return s.replace(/\s{2,}/g, ' ').trim();
}

/**
 * Rows for the Ledger: the chip filters the user picked win; the smart search fills the
 * rest. Text words must all match (merchant, note, account, category or amount).
 */
export function smartFilterRows(rows: readonly LedgerRow[], base: LedgerFilter, sq: SmartQuery): LedgerRow[] {
  const eff: LedgerFilter = {
    ...base,
    q: '',
    type: base.type !== 'all' ? base.type : sq.type,
    accountId: base.accountId ?? sq.accountId,
    categoryId: base.categoryId ?? sq.categoryId,
    review: base.review || sq.review,
  };
  return filterRows(rows, eff).filter(
    (r) =>
      (sq.min === null || r.amount >= sq.min) &&
      (sq.max === null || r.amount <= sq.max) &&
      sq.words.every((w) => matchesSearch(r, w)),
  );
}
