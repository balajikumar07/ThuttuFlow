/**
 * Business rules for Screens 0, 2, 3 and 4 (pure functions, no DB).
 */
import {
  borrowDueDate,
  entryDays,
  matchRule,
  orderByUsage,
  planAdd,
  type AddDraft,
} from '@/domain/addEntry';
import {
  dayKeyOf,
  formatDayHeader,
  formatDayMonth,
  formatLongDateTime,
  formatTimeIST,
  greetingIST,
  istStartOfDay,
  monthLabel,
  monthName,
  recentMonths,
} from '@/domain/dates';
import {
  bankFlow,
  borrowedDue,
  cardUnbilled,
  monthSummary,
  spendByCategory,
  utilisation,
} from '@/domain/home';
import { initials, percentOf, spendingInsight } from '@/domain/insights';
import {
  accountShort,
  filterRows,
  groupByDay,
  isFiltered,
  kindLabel,
  matchesSearch,
  NO_FILTER,
  rowTitle,
  totals,
  upiApps,
  type AccountRef,
  type CategoryRef,
  type LedgerRow,
} from '@/domain/ledger';
import {
  formatCountdown,
  formatPause,
  isLockedOut,
  LOCK_CLEAR,
  nextPauseMs,
  registerFailure,
  remainingMs,
  shouldLockOnResume,
} from '@/domain/lockout';
import { decodeSetting } from '@/db/settingsKeys';

const IST = (y: number, m: number, d: number, h = 0, min = 0) =>
  istStartOfDay(y, m, d) + h * 3_600_000 + min * 60_000;

const bank: AccountRef = { id: 1, type: 'bank', nickname: 'HDFC', last4: '4821' };
const card: AccountRef = { id: 2, type: 'card', nickname: 'Coral', last4: '9012' };
const cash: AccountRef = { id: 3, type: 'cash', nickname: 'Cash in hand', last4: null };
const bank2: AccountRef = { id: 4, type: 'bank', nickname: 'SBI', last4: '0417' };
const food: CategoryRef = {
  id: 10,
  kind: 'expense',
  name: 'Food and dining',
  icon: 'food',
  colorSlot: 0,
  systemCode: null,
};
const fuel: CategoryRef = {
  id: 11,
  kind: 'expense',
  name: 'Fuel and commute',
  icon: 'fuel',
  colorSlot: 2,
  systemCode: null,
};
const freelance: CategoryRef = {
  id: 20,
  kind: 'extra',
  name: 'Freelance',
  icon: 'briefcase',
  colorSlot: 0,
  systemCode: null,
};
const salary: CategoryRef = {
  id: 30,
  kind: 'system',
  name: 'Salary',
  icon: 'wallet',
  colorSlot: 0,
  systemCode: 'salary',
};

let nextId = 1;
function row(p: Partial<LedgerRow>): LedgerRow {
  return {
    id: nextId++,
    kind: 'expense',
    subtype: null,
    amount: 10_000,
    occurredAt: IST(2026, 12, 2, 20, 15),
    merchant: null,
    note: null,
    mode: null,
    upiApp: null,
    source: 'manual',
    ref: null,
    needsReview: false,
    account: bank,
    toAccount: null,
    category: food,
    ...p,
  };
}

const dec = [
  row({
    kind: 'income',
    amount: 4_800_000,
    category: salary,
    merchant: 'Salary — December',
    occurredAt: IST(2026, 12, 1, 9),
  }),
  row({
    kind: 'transfer',
    subtype: 'card_bill',
    amount: 1_000_000,
    category: null,
    toAccount: card,
    occurredAt: IST(2026, 12, 1, 11),
  }),
  row({
    kind: 'expense',
    amount: 34_950,
    merchant: 'Swiggy',
    upiApp: 'GPay',
    note: 'Dinner with Karthik',
    occurredAt: IST(2026, 12, 2, 20, 15),
  }),
  row({
    kind: 'expense',
    amount: 120_000,
    account: card,
    category: fuel,
    merchant: 'Indian Oil',
    occurredAt: IST(2026, 12, 2, 9, 10),
  }),
  row({
    kind: 'income',
    amount: 200_000,
    account: cash,
    category: freelance,
    occurredAt: IST(2026, 12, 2, 18, 40),
  }),
  row({
    kind: 'expense',
    amount: 4_000,
    account: cash,
    merchant: 'Tea stall',
    occurredAt: IST(2026, 12, 3, 16, 30),
  }),
  row({
    kind: 'transfer',
    subtype: 'self_transfer',
    amount: 500_000,
    category: null,
    toAccount: bank2,
    upiApp: 'Paytm',
    occurredAt: IST(2026, 12, 3, 21),
  }),
];

describe('Screen 0: lockout (brief §5a)', () => {
  it('pauses after 5 wrong PINs, then longer each time', () => {
    let s = LOCK_CLEAR;
    for (let i = 0; i < 4; i++) s = registerFailure(s, 0);
    expect(s).toEqual({ fails: 4, level: 0, until: null });
    s = registerFailure(s, 1000);
    expect(s).toEqual({ fails: 0, level: 1, until: 31_000 });
    expect(isLockedOut(s, 30_999)).toBe(true);
    expect(isLockedOut(s, 31_000)).toBe(false);
    expect(nextPauseMs(s)).toBe(60_000);
    for (let i = 0; i < 5; i++) s = registerFailure(s, 100_000);
    expect(s.until).toBe(160_000);
    for (let i = 0; i < 5; i++) s = registerFailure(s, 0);
    expect(s.until).toBe(300_000);
    for (let i = 0; i < 10; i++) s = registerFailure(s, 0);
    expect(s.until).toBe(900_000); // stays at 15 minutes
  });

  it('countdown text never shows 0:00 while locked', () => {
    expect(formatCountdown(28_000)).toBe('0:28');
    expect(formatCountdown(65_000)).toBe('1:05');
    expect(formatCountdown(1)).toBe('0:01');
    expect(remainingMs({ fails: 0, level: 1, until: 100 }, 150)).toBe(0);
    expect(formatPause(30_000)).toBe('30 seconds');
    expect(formatPause(60_000)).toBe('1 minute');
    expect(formatPause(300_000)).toBe('5 minutes');
  });

  it('auto-lock on resume follows the setting', () => {
    expect(shouldLockOnResume(null, 1e9, 'immediate')).toBe(false);
    expect(shouldLockOnResume(0, 0, 'immediate')).toBe(true);
    expect(shouldLockOnResume(0, 59_999, '1m')).toBe(false);
    expect(shouldLockOnResume(0, 60_000, '1m')).toBe(true);
    expect(shouldLockOnResume(0, 299_999, '5m')).toBe(false);
  });

  it('lock counters survive bad stored values', () => {
    expect(decodeSetting('lock_fails', '3')).toBe(3);
    expect(decodeSetting('lock_fails', 'x')).toBe(0);
    expect(decodeSetting('lock_level', '-1')).toBe(0);
    expect(decodeSetting('lock_until', '')).toBeNull();
    expect(decodeSetting('lock_until', '1234')).toBe(1234);
  });
});

describe('Screen 2: Home figures (brief §7)', () => {
  it('income, spent, extra and net leave transfers out', () => {
    expect(monthSummary(dec)).toEqual({
      income: 5_000_000,
      spent: 158_950,
      extra: 200_000,
      net: 5_000_000 - 158_950,
    });
  });

  it('spend by category, biggest first, with bank / card scopes', () => {
    const all = spendByCategory(dec, 'all');
    expect(all.map((c) => [c.name, c.paise])).toEqual([
      ['Fuel and commute', 120_000],
      ['Food and dining', 38_950],
    ]);
    expect(spendByCategory(dec, 'card').map((c) => c.paise)).toEqual([120_000]);
    expect(spendByCategory(dec, 'bank').map((c) => c.paise)).toEqual([34_950]);
  });

  it('card unbilled counts only that card inside the cycle', () => {
    expect(cardUnbilled(dec, card.id, IST(2026, 12, 1), IST(2026, 12, 16))).toBe(120_000);
    expect(cardUnbilled(dec, card.id, IST(2026, 12, 3), IST(2026, 12, 16))).toBe(0);
    expect(utilisation(120_000, 5_000_000)).toBeCloseTo(0.024);
    expect(utilisation(1, null)).toBe(0);
  });

  it('bank card In / Out', () => {
    expect(bankFlow(dec, bank.id)).toEqual({ in: 4_800_000, out: 34_950 });
  });

  it('borrowed due: unpaid total and the part due this month', () => {
    const end = IST(2027, 1, 1);
    expect(
      borrowedDue(
        [
          { amount: 500_000, paid: 250_000, dueDate: IST(2026, 12, 31) },
          { amount: 550_000, paid: 0, dueDate: IST(2027, 1, 31) },
          { amount: 100_000, paid: 100_000, dueDate: IST(2026, 12, 10) },
        ],
        end,
      ),
    ).toEqual({ total: 800_000, dueThisMonth: 250_000 });
  });

  it('insight compares with last month only when last month had spending', () => {
    const now = [{ categoryId: 1, name: 'Food', paise: 8_800 }];
    expect(spendingInsight(now, [])).toBeNull();
    expect(spendingInsight(now, [{ categoryId: 1, name: 'Food', paise: 10_000 }])).toEqual({
      name: 'Food',
      percent: 12,
      direction: 'less',
    });
    expect(spendingInsight(now, [{ categoryId: 1, name: 'Food', paise: 9_000 }])).toBeNull();
    expect(percentOf(1, 1000)).toBe(1);
    expect(percentOf(0, 1000)).toBe(0);
    expect(initials('Balaji Kumar')).toBe('BK');
  });
});

describe('Screen 3: Ledger', () => {
  it('In / Out leave transfers out; count includes them', () => {
    expect(totals(dec)).toEqual({ count: 7, inPaise: 5_000_000, outPaise: 158_950 });
  });

  it('type filters', () => {
    const f = (type: typeof NO_FILTER.type) => filterRows(dec, { ...NO_FILTER, type }).length;
    expect(f('debit')).toBe(3);
    expect(f('credit')).toBe(2);
    expect(f('self')).toBe(1);
    expect(f('bill')).toBe(1);
    expect(isFiltered(NO_FILTER)).toBe(false);
    expect(isFiltered({ ...NO_FILTER, q: ' x ' })).toBe(true);
  });

  it('account filter matches either side of a transfer; UPI filter', () => {
    expect(filterRows(dec, { ...NO_FILTER, accountId: card.id }).length).toBe(2);
    expect(filterRows(dec, { ...NO_FILTER, upi: 'Paytm' }).length).toBe(1);
    expect(upiApps(dec)).toEqual(['GPay', 'Paytm']);
  });

  it('search by merchant, note, account or amount', () => {
    const swiggy = dec[2]!;
    expect(matchesSearch(swiggy, 'swig')).toBe(true);
    expect(matchesSearch(swiggy, 'karthik')).toBe(true);
    expect(matchesSearch(swiggy, '4821')).toBe(true);
    expect(matchesSearch(swiggy, '349.5')).toBe(true);
    expect(matchesSearch(swiggy, '₹349.50')).toBe(true);
    expect(matchesSearch(swiggy, '1,200')).toBe(false);
    expect(matchesSearch(dec[3]!, '1,200')).toBe(true);
  });

  it('groups by IST day with a daily net, oldest first by default', () => {
    const asc = groupByDay(dec, 'asc');
    expect(asc.map((s) => s.title)).toEqual([
      '01 Dec 2026 • Tue',
      '02 Dec 2026 • Wed',
      '03 Dec 2026 • Thu',
    ]);
    expect(asc[0]!.net).toBe(4_800_000);
    expect(asc[1]!.net).toBe(200_000 - 34_950 - 120_000);
    expect(asc[1]!.data.map((r) => r.amount)).toEqual([120_000, 200_000, 34_950]);
    const desc = groupByDay(dec, 'desc');
    expect(desc[0]!.title).toBe('03 Dec 2026 • Thu');
    expect(desc[2]!.data[0]!.amount).toBe(1_000_000);
  });

  it('titles and labels', () => {
    expect(rowTitle(dec[1]!)).toBe('Coral bill payment');
    expect(rowTitle(dec[4]!)).toBe('Extra: Freelance');
    expect(rowTitle(dec[6]!)).toBe('Transfer to SBI');
    expect(kindLabel(dec[6]!)).toBe('Self-transfer');
    expect(kindLabel(dec[1]!)).toBe('Card bill');
    expect(accountShort(bank)).toBe('HDFC ••4821');
    expect(accountShort(cash)).toBe('Cash in hand');
  });
});

describe('dates for the screens', () => {
  const ts = IST(2026, 12, 2, 20, 15);
  it('formats', () => {
    expect(formatTimeIST(ts)).toBe('8:15 PM');
    expect(formatDayHeader(ts)).toBe('02 Dec 2026 • Wed');
    expect(formatLongDateTime(ts)).toBe('Wed, 02 Dec 2026 • 8:15 PM');
    expect(formatDayMonth(2027, 1, 5)).toBe('5 Jan');
    expect(monthLabel('2026-12')).toBe('Dec 2026');
    expect(monthName('2026-11')).toBe('November');
    expect(dayKeyOf(IST(2026, 12, 2, 23, 59))).toBe('2026-12-02');
    expect(recentMonths(ts, 3)).toEqual(['2026-12', '2026-11', '2026-10']);
  });
  it('greets by IST time', () => {
    expect(greetingIST(IST(2026, 12, 2, 8))).toBe('Good morning');
    expect(greetingIST(IST(2026, 12, 2, 13))).toBe('Good afternoon');
    expect(greetingIST(IST(2026, 12, 2, 20))).toBe('Good evening');
  });
});

describe('Screen 4: Add entry', () => {
  const now = IST(2026, 12, 10, 10, 42);
  const accounts = [bank, card, cash, bank2];
  const base: AddDraft = {
    tab: 'exp',
    amount: '349.50',
    occurredAt: now,
    note: '  Dinner  ',
    categoryId: food.id,
    accountId: cash.id,
    sourceId: null,
    xferType: 'bill',
    fromId: bank.id,
    toId: card.id,
    lender: '',
    plan: 'this_month',
    dueDay: null,
    matchSms: true,
  };

  it('expense: amount in paise, category and account needed', () => {
    const r = planAdd(base, accounts, now);
    expect(r).toEqual({
      ok: true,
      plan: expect.objectContaining({
        table: 'transactions',
        kind: 'expense',
        amount: 34_950,
        categoryId: food.id,
        accountId: cash.id,
        note: 'Dinner',
        mode: 'Cash',
      }),
    });
    expect(planAdd({ ...base, amount: '' }, accounts, now)).toEqual({ ok: false, error: 'empty' });
    expect(planAdd({ ...base, amount: '0' }, accounts, now)).toEqual({ ok: false, error: 'zero' });
    expect(planAdd({ ...base, categoryId: null }, accounts, now)).toEqual({
      ok: false,
      error: 'category',
    });
    expect(planAdd({ ...base, accountId: 99 }, accounts, now)).toEqual({
      ok: false,
      error: 'account',
    });
  });

  it('extra money is income with its source, never into a credit card', () => {
    const inc = { ...base, tab: 'inc' as const, amount: '2000', sourceId: freelance.id };
    expect(planAdd(inc, accounts, now)).toMatchObject({
      ok: true,
      plan: { kind: 'income', amount: 200_000, categoryId: freelance.id },
    });
    expect(planAdd({ ...inc, sourceId: null }, accounts, now)).toEqual({
      ok: false,
      error: 'source',
    });
    expect(planAdd({ ...inc, accountId: card.id }, accounts, now)).toEqual({
      ok: false,
      error: 'account',
    });
  });

  it('transfer: card bill and self-transfer are transfers, never spending', () => {
    const x = { ...base, tab: 'xfer' as const, amount: '10000' };
    expect(planAdd(x, accounts, now)).toMatchObject({
      ok: true,
      plan: {
        kind: 'transfer',
        subtype: 'card_bill',
        accountId: bank.id,
        toAccountId: card.id,
        categoryId: null,
      },
    });
    expect(planAdd({ ...x, xferType: 'self', toId: bank2.id }, accounts, now)).toMatchObject({
      ok: true,
      plan: { kind: 'transfer', subtype: 'self_transfer' },
    });
    expect(planAdd({ ...x, toId: bank.id }, accounts, now)).toEqual({ ok: false, error: 'same' });
    expect(planAdd({ ...x, toId: bank2.id }, accounts, now)).toEqual({
      ok: false,
      error: 'billNeedsCard',
    });
    expect(planAdd({ ...x, fromId: null }, accounts, now)).toEqual({ ok: false, error: 'from' });
  });

  it('borrowed goes to borrowings, never income or spending', () => {
    const b = { ...base, tab: 'bor' as const, amount: '5000', lender: '  Karthik S ' };
    const r = planAdd(b, accounts, now);
    expect(r).toMatchObject({
      ok: true,
      plan: {
        table: 'borrowings',
        person: 'Karthik S',
        amount: 500_000,
        dueDate: IST(2026, 12, 31),
      },
    });
    expect(planAdd({ ...b, lender: ' ' }, accounts, now)).toEqual({ ok: false, error: 'lender' });
    expect(planAdd({ ...b, plan: 'custom' }, accounts, now)).toEqual({
      ok: false,
      error: 'dueDay',
    });
  });

  it('repay-by dates', () => {
    expect(borrowDueDate('this_month', null, now)).toBe(IST(2026, 12, 31));
    expect(borrowDueDate('next_month', null, now)).toBe(IST(2027, 1, 31));
    expect(borrowDueDate('custom', 20, now)).toBe(IST(2026, 12, 20));
    expect(borrowDueDate('custom', 5, now)).toBe(IST(2027, 1, 5));
    expect(borrowDueDate('custom', 31, IST(2027, 2, 3))).toBe(IST(2027, 2, 28));
  });

  it('date choices keep the time of day', () => {
    const d = entryDays(now, 3);
    expect(d.map((x) => x.at)).toEqual([now, IST(2026, 12, 9, 10, 42), IST(2026, 12, 8, 10, 42)]);
    expect(entryDays(IST(2027, 1, 1, 9), 2)[1]!.at).toBe(IST(2026, 12, 31, 9));
  });

  it('most used categories first, then seed order; merchant rules', () => {
    const list = [{ id: 1 }, { id: 2 }, { id: 3 }];
    expect(
      orderByUsage(
        list,
        new Map([
          [3, 5],
          [2, 5],
        ]),
      ).map((c) => c.id),
    ).toEqual([2, 3, 1]);
    const rules = [{ keyword: 'swiggy', categoryId: 10 }];
    expect(matchRule('SWIGGY INSTAMART', rules)).toBe(10);
    expect(matchRule('Zomato', rules)).toBeNull();
    expect(matchRule('  ', rules)).toBeNull();
  });
});
