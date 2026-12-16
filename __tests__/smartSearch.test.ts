/**
 * Ledger smart search: plain words → filters (offline). Today is 16 Dec 2026 in these tests.
 */
import { istStartOfDay } from '@/domain/dates';
import type { AccountRef, CategoryRef, LedgerRow } from '@/domain/ledger';
import { NO_FILTER } from '@/domain/ledger';
import { isSmart, parseSmartQuery, removePart, smartFilterRows, type SmartContext } from '@/domain/smartSearch';

const D = (y: number, m: number, d: number) => istStartOfDay(y, m, d);
const NOW = D(2026, 12, 16) + 12 * 3_600_000;

const cat = (id: number, name: string, kind: CategoryRef['kind'] = 'expense', systemCode: string | null = null): CategoryRef => ({
  id,
  kind,
  name,
  icon: 'tag',
  colorSlot: 1,
  systemCode,
});
const CATS: CategoryRef[] = [
  cat(1, 'Food and dining'),
  cat(2, 'Groceries'),
  cat(3, 'Fuel and commute'),
  cat(4, 'Travel'),
  cat(5, 'Bills and utilities'),
  cat(6, 'Rent'),
  cat(7, 'Shopping'),
  cat(8, 'Health and gym'),
  cat(9, 'Entertainment'),
  cat(10, 'Personal'),
  cat(11, 'Other'),
  cat(20, 'Salary', 'system', 'salary'),
  cat(21, 'Refund / cashback', 'extra', 'refund'),
  cat(22, 'Freelance', 'extra'),
];
const ACCS: AccountRef[] = [
  { id: 100, type: 'bank', nickname: 'CUB', last4: '4821' },
  { id: 101, type: 'bank', nickname: 'ICICI', last4: 'X888' },
  { id: 102, type: 'card', nickname: 'Coral', last4: '9012' },
  { id: 103, type: 'cash', nickname: 'Cash', last4: null },
];
const CTX: SmartContext = { categories: CATS, accounts: ACCS, rules: [{ keyword: 'annapoorna', categoryId: 1 }], now: NOW };
const P = (q: string, ctx: SmartContext = CTX) => parseSmartQuery(q, ctx);

describe('categories', () => {
  it('"food bill" → Food and dining, "bill" is not searched', () => {
    const r = P('food bill');
    expect(r.categoryId).toBe(1);
    expect(r.words).toEqual([]);
  });
  it('"petrol october" → Fuel and commute in October 2026', () => {
    const r = P('petrol october');
    expect(r.categoryId).toBe(3);
    expect(r.range).toEqual({ start: D(2026, 10, 1), end: D(2026, 11, 1) });
    expect(r.rangeLabel).toBe('October 2026');
  });
  it('your own category name wins over the built-in word list', () => {
    const r = P('petrol', { ...CTX, categories: [...CATS, cat(30, 'Petrol')] });
    expect(r.categoryId).toBe(30);
  });
  it('words of category names: "gym", "groceries", "utilities", "refund"', () => {
    expect(P('gym').categoryId).toBe(8);
    expect(P('groceries').categoryId).toBe(2);
    expect(P('utilities').categoryId).toBe(5);
    expect(P('refunds').categoryId).toBe(21);
    expect(P('salary this year').categoryId).toBe(20);
  });
  it('"food bills" means Food, but "bills" alone means Bills and utilities', () => {
    expect(P('food bills').categoryId).toBe(1);
    expect(P('bills').categoryId).toBe(5);
    expect(P('electricity bill').categoryId).toBe(5);
  });
  it('a renamed or removed category is not guessed', () => {
    const r = P('petrol', { ...CTX, categories: CATS.filter((c) => c.id !== 3) });
    expect(r.categoryId).toBeNull();
    expect(r.words).toEqual(['petrol']);
  });
});

describe('where does it go', () => {
  it('"where do i put gym fees" → Health and gym, offered as a hint, no text search', () => {
    const r = P('where do i put gym fees');
    expect(r.where).toBe(true);
    expect(r.categoryId).toBe(8);
    expect(r.hint).toBe(8);
    expect(r.words).toEqual([]);
  });
  it('"which category for biryani" → Food', () => {
    expect(P('which category for biryani').hint).toBe(1);
  });
  it('an unknown thing: asked, but no hint', () => {
    const r = P('where should i put zxqv');
    expect(r.where).toBe(true);
    expect(r.hint).toBeNull();
    expect(r.words).toEqual([]);
  });
});

describe('shop names', () => {
  it('"swiggy" searches Swiggy only; Food is a hint, not a filter', () => {
    const r = P('swiggy');
    expect(r.words).toEqual(['swiggy']);
    expect(r.categoryId).toBeNull();
    expect(r.hint).toBe(1);
  });
  it('your merchant rules count as shop names', () => {
    expect(P('annapoorna').hint).toBe(1);
  });
  it('"swiggy 1 oct to 15 oct above 300"', () => {
    const r = P('swiggy 1 oct to 15 oct above 300');
    expect(r.words).toEqual(['swiggy']);
    expect(r.range).toEqual({ start: D(2026, 10, 1), end: D(2026, 10, 16) });
    expect(r.rangeLabel).toBe('1 Oct – 15 Oct');
    expect(r.min).toBe(30_000);
    expect(r.max).toBeNull();
  });
  it('"indian oil" (two words) and "hpcl"', () => {
    expect(P('indian oil').words).toEqual(['indian oil']);
    expect(P('hpcl last month').hint).toBe(3);
  });
});

describe('dates', () => {
  it('a month without a year is the most recent one', () => {
    expect(P('october').range!.start).toBe(D(2026, 10, 1));
    expect(P('december').range!.start).toBe(D(2026, 12, 1));
    // January hasn't come yet in 2027, so it is January 2026.
    expect(P('jan').range).toEqual({ start: D(2026, 1, 1), end: D(2026, 2, 1) });
  });
  it('"oct 2025", "1/10 to 15/11", "1 to 15 oct", "oct to dec"', () => {
    expect(P('oct 2025').range).toEqual({ start: D(2025, 10, 1), end: D(2025, 11, 1) });
    expect(P('1/10 to 15/11').range).toEqual({ start: D(2026, 10, 1), end: D(2026, 11, 16) });
    expect(P('1 to 15 oct').range).toEqual({ start: D(2026, 10, 1), end: D(2026, 10, 16) });
    expect(P('from oct to dec').range).toEqual({ start: D(2026, 10, 1), end: D(2027, 1, 1) });
  });
  it('a range across the new year: "nov to feb" ends in the most recent February', () => {
    expect(P('nov to feb').range).toEqual({ start: D(2025, 11, 1), end: D(2026, 3, 1) });
  });
  it('a single day: "5 oct", "on 2nd dec"', () => {
    expect(P('5 oct').range).toEqual({ start: D(2026, 10, 5), end: D(2026, 10, 6) });
    expect(P('on 2nd dec').range).toEqual({ start: D(2026, 12, 2), end: D(2026, 12, 3) });
    // 20 Dec is still ahead, so it means last year.
    expect(P('20 dec').range!.start).toBe(D(2025, 12, 20));
  });
  it('today, yesterday, this week (from Monday), last month, last 10 days, in 2025', () => {
    expect(P('today').range).toEqual({ start: D(2026, 12, 16), end: D(2026, 12, 17) });
    expect(P('yesterday').range).toEqual({ start: D(2026, 12, 15), end: D(2026, 12, 16) });
    // 16 Dec 2026 is a Wednesday.
    expect(P('this week').range).toEqual({ start: D(2026, 12, 14), end: D(2026, 12, 17) });
    expect(P('last week').range).toEqual({ start: D(2026, 12, 7), end: D(2026, 12, 14) });
    expect(P('last month').range).toEqual({ start: D(2026, 11, 1), end: D(2026, 12, 1) });
    expect(P('last 10 days').range).toEqual({ start: D(2026, 12, 7), end: D(2026, 12, 17) });
    expect(P('in 2025').range).toEqual({ start: D(2025, 1, 1), end: D(2026, 1, 1) });
  });
  it('bad dates are not dates: "31 feb", "1.5k", a plain "2025"', () => {
    expect(P('31 feb').range).toBeNull();
    expect(P('above 1.5k').range).toBeNull();
    expect(P('above 1.5k').min).toBe(150_000);
    expect(P('2025').range).toBeNull();
    expect(P('2025').words).toEqual(['2025']);
  });
});

describe('amounts', () => {
  it('above / under / between, with ₹, k and lakh', () => {
    expect(P('above ₹500').min).toBe(50_000);
    expect(P('more than 2k').min).toBe(200_000);
    expect(P('under 1,000').max).toBe(100_000);
    expect(P('less than 1 lakh').max).toBe(10_000_000);
    const b = P('between 200 and 800');
    expect([b.min, b.max]).toEqual([20_000, 80_000]);
    expect(b.range).toBeNull();
  });
});

describe('types and accounts', () => {
  it('spent / received / card bill / transfer / review', () => {
    expect(P('spent above 500 last month').type).toBe('debit');
    expect(P('received from ravi').type).toBe('credit');
    expect(P('icici card bill').type).toBe('bill');
    expect(P('self transfer').type).toBe('self');
    expect(P('needs review').review).toBe(true);
  });
  it('accounts by nickname or digits ("cub", "x888", "4821")', () => {
    expect(P('cub').accountId).toBe(100);
    expect(P('x888').accountId).toBe(101);
    expect(P('4821').accountId).toBe(100);
    expect(P('icici card bill').accountId).toBe(101);
    expect(P('cash food').accountId).toBe(103);
    // One card only: "card" means it.
    expect(P('card swiggy').accountId).toBe(102);
  });
});

describe('plain search still works', () => {
  it('names and amounts are searched as text, as before', () => {
    const r = P('ganesh');
    expect(r.words).toEqual(['ganesh']);
    expect(isSmart(r)).toBe(false);
    expect(P('349.50').words).toEqual(['349.50']);
    expect(P('ravi.k@okicici').words).toEqual(['ravi.k@okicici']);
  });
  it('empty text understands nothing', () => {
    expect(P('   ').parts).toEqual([]);
  });
});

describe('chips', () => {
  it('removing a chip cuts its words out of the search text', () => {
    const q = 'petrol october above 500';
    const r = P(q);
    const date = r.parts.find((p) => p.kind === 'date')!;
    expect(removePart(q, date)).toBe('petrol above 500');
    const amt = r.parts.find((p) => p.kind === 'amount')!;
    expect(amt.min).toBe(50_000);
    expect(removePart(q, amt)).toBe('petrol october');
  });
});

describe('smartFilterRows', () => {
  const row = (id: number, o: Partial<LedgerRow>): LedgerRow =>
    ({
      id,
      kind: 'expense',
      subtype: null,
      amount: 10_000,
      occurredAt: D(2026, 10, 5),
      merchant: null,
      note: null,
      account: ACCS[0]!,
      toAccount: null,
      category: CATS[0]!,
      mode: null,
      upiApp: null,
      source: 'sms',
      needsReview: false,
      ...o,
    }) as LedgerRow;
  const rows = [
    row(1, { merchant: 'SWIGGY', amount: 45_000 }),
    row(2, { merchant: 'SWIGGY', amount: 20_000 }),
    row(3, { merchant: 'HPCL', category: CATS[2]!, amount: 80_000 }),
    row(4, { kind: 'transfer', subtype: 'self_transfer', amount: 100, category: null }),
    row(5, { kind: 'income', category: CATS[11]!, amount: 8_500_000 }),
  ];
  it('amount limits and text words', () => {
    const sq = P('swiggy above 300');
    expect(smartFilterRows(rows, NO_FILTER, sq).map((r) => r.id)).toEqual([1]);
  });
  it('"spent" never includes transfers or income', () => {
    expect(smartFilterRows(rows, NO_FILTER, P('spent')).map((r) => r.id)).toEqual([1, 2, 3]);
  });
  it('a chip picked by hand wins over the search', () => {
    const sq = P('petrol');
    expect(smartFilterRows(rows, { ...NO_FILTER, categoryId: 1 }, sq).map((r) => r.id)).toEqual([1, 2]);
  });
});
