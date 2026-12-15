/**
 * Phase 9a: SMS reader. Every fake sample in src/sms/fixtures goes through the pure
 * classifier; then the DB rules (dedupe, idempotent re-runs, transfer pairs, manual twins,
 * checkpoint) run on a real SQLite.
 */
import { drizzle } from 'drizzle-orm/expo-sqlite';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import { eq } from 'drizzle-orm';

import type { AppDb } from '@/db/client';
import migrations from '@/db/migrations/migrations';
import { listCategories, loadRows, needsReviewCount, saveMerchantRule } from '@/db/queries/ledger';
import { addIgnored } from '@/db/queries/profile';
import { getSettings, setSetting } from '@/db/queries/settings';
import { ingestBatch, ingestSms, loadSmsContext } from '@/db/queries/sms';
import * as schema from '@/db/schema';
import { seedIfNeeded } from '@/db/seed';
import { istStartOfDay } from '@/domain/dates';
import { bankOfSender, isCardSender, matchesKeyword, normalizeSender } from '@/sms/banks';
import { classifySms, dedupeKey, occurredAt, ruleCategory, type SmsAccount, type SmsContext } from '@/sms/classify';
import { SAMPLES } from '@/sms/fixtures/samples';
import { digitsMatch, findAmount, findBodyTime, findDigits, findDirection, junkReason, toPaise } from '@/sms/parse';

import { createTestSqlite } from './helpers/nodeExpoSqlite';

const H = 3_600_000;
const IST = (y: number, m: number, d: number, h = 0) => istStartOfDay(y, m, d) + h * H;
const ACTIVATION = IST(2026, 12, 1);
const RECEIVED = IST(2026, 12, 20, 12);

const ACCOUNTS: SmsAccount[] = [
  ['bank', '4821'],
  ['bank', '0417'],
  ['bank', '1122'],
  ['bank', '7788'],
  ['bank', '3344'],
  ['bank', '5005'],
  ['card', '9012'],
  ['card', '5530'],
  ['card', '6611'],
  ['card', '2244'],
].map(([type, last4], i) => ({
  id: i + 1,
  type: type as 'bank' | 'card',
  last4: last4!,
  smsKeyword: null,
  smsTracking: last4 !== '5005',
}));
const RULES = ['swiggy', 'zomato', 'netflix', 'amazon', 'airtel', 'flipkart'];
const CATS = { salary: 101, refund: 102, uncategorized: 103 };

const ctx: SmsContext = {
  activationTs: ACTIVATION,
  accounts: ACCOUNTS,
  ignored: [
    { type: 'sender', pattern: 'SBIPSG' },
    { type: 'keyword', pattern: 'insurance premium' },
  ],
  rules: RULES.map((k, i) => ({ keyword: k, categoryId: 200 + i })),
  categories: CATS,
};

const idOf = (last4: string) => ACCOUNTS.find((a) => a.last4 === last4)!.id;
const catOf = (c: string | null) =>
  c === null ? null : c in CATS ? CATS[c as keyof typeof CATS] : 200 + RULES.indexOf(c);

describe('sample SMS (fake, bank formats)', () => {
  it('has at least 60 samples across the five banks', () => {
    expect(SAMPLES.length).toBeGreaterThanOrEqual(60);
    for (const b of ['HDFC', 'SBI', 'ICICI', 'AXIS', 'KOTAK']) {
      expect(SAMPLES.filter((s) => s.bank === b).length).toBeGreaterThanOrEqual(5);
    }
  });

  it.each(SAMPLES.map((s) => [s.id, s] as const))('%s', (_id, s) => {
    const d = classifySms({ sender: s.sender, body: s.body, receivedAt: RECEIVED }, ctx);
    if ('skip' in s.expect) {
      expect(d).toEqual({ action: 'skip', reason: s.expect.skip });
      return;
    }
    const e = s.expect;
    expect(d.action).toBe('save');
    if (d.action !== 'save') return;
    const p = d.plan;
    expect(p.kind).toBe(e.kind);
    expect(p.amount).toBe(e.amount);
    if (e.subtype !== undefined) expect(p.subtype).toBe(e.subtype);
    if (e.account !== undefined) expect(p.accountId).toBe(e.account === null ? null : idOf(e.account));
    if (e.to !== undefined) expect(p.toAccountId).toBe(idOf(e.to));
    if (e.category !== undefined) {
      expect(p.categoryId).toBe(e.kind === 'expense' && e.category === null ? CATS.uncategorized : catOf(e.category));
    }
    if (e.merchant !== undefined) expect(p.merchant).toBe(e.merchant);
    if (e.mode !== undefined) expect(p.mode).toBe(e.mode);
    if (e.ref !== undefined) expect(p.ref).toBe(e.ref);
    if (e.review !== undefined) expect(p.needsReview).toBe(e.review);
  });
});

describe('reader pieces', () => {
  it('recognises bank senders', () => {
    expect(normalizeSender('vm-hdfcbk-s')).toBe('VM-HDFCBK');
    expect(bankOfSender('JD-ICICIT')).toBe('ICICI');
    expect(bankOfSender('VM-AIRTEL')).toBeNull();
    expect(isCardSender('VM-SBICRD')).toBe(true);
    expect(matchesKeyword('AD-FEDBNK', 'fedbnk')).toBe(true);
    expect(matchesKeyword('AD-FEDBNK', 'ab')).toBe(false);
  });

  it('reads amounts in paise, skipping balances and limits', () => {
    expect(toPaise('1,02,340.5')).toBe(10_234_050);
    expect(toPaise('0')).toBeNull();
    expect(findAmount('Avl Bal Rs 9,000.00. Rs 250 debited')).toBe(25_000);
    expect(findAmount('debited by 420.0 on date')).toBe(42_000);
    expect(findAmount('no money here')).toBeNull();
  });

  it('decides direction by the first verb', () => {
    expect(findDirection('Rs 5 debited from A/c and credited to B')).toBe('debit');
    expect(findDirection('credited with Rs 5')).toBe('credit');
    expect(findDirection('hello')).toBeNull();
  });

  it('keeps only masked 4-digit groups, never phone numbers', () => {
    expect(findDigits('A/c XX4821 to A/c *0417, call 18002586161, card ending 9012')).toEqual(['4821', '0417', '9012']);
    // ICICI: 3 digits after the mask; plain 3-digit numbers are not account digits.
    expect(findDigits('ICICI Bank Acct XX123 credited; SMS BLOCK 123 to 9215676766, OTP 456')).toEqual(['123']);
    expect(digitsMatch('4123', '123')).toBe(true);
    expect(digitsMatch('4123', '4123')).toBe(true);
    expect(digitsMatch('4123', '412')).toBe(false);
    expect(digitsMatch('4123', '5123')).toBe(false);
    expect(digitsMatch(null, '123')).toBe(false);
    // Saved "X123" (only 3 digits known).
    expect(digitsMatch('X123', '123')).toBe(true);
    expect(digitsMatch('X123', '4123')).toBe(true);
    expect(digitsMatch('X123', '4123', true)).toBe(false);
    expect(digitsMatch('X123', '1234')).toBe(false);
  });

  it('reads the date and time written in the SMS', () => {
    expect(findBodyTime('on 06Dec26 at 10:05')).toEqual({ at: IST(2026, 12, 6) + 10 * H + 5 * 60_000, hasTime: true });
    expect(findBodyTime('on 2026-12-05:14:22:10')!.at).toBe(IST(2026, 12, 5) + 14 * H + 22 * 60_000);
    expect(findBodyTime('nothing')).toBeNull();
  });

  it('uses the written time only when it is plausible', () => {
    const t = { at: IST(2026, 12, 18, 9), hasTime: true };
    expect(occurredAt(t, RECEIVED)).toBe(t.at);
    expect(occurredAt({ at: IST(2026, 12, 25), hasTime: true }, RECEIVED)).toBe(RECEIVED);
    expect(occurredAt({ at: IST(2026, 11, 1), hasTime: true }, RECEIVED)).toBe(RECEIVED);
    expect(occurredAt({ at: IST(2026, 12, 20, 12), hasTime: false }, RECEIVED + H)).toBe(RECEIVED + H);
  });

  it('never treats an OTP or a promo as money', () => {
    expect(junkReason('Your OTP is 1234 for Rs 500 debited')).toBe('otp');
    expect(junkReason('Rs 500 debited from A/c XX1234')).toBeNull();
  });

  it('builds the dedupe key from the reference, else a 2-minute bucket', () => {
    expect(dedupeKey({ direction: 'debit', amount: 100, ref: 'ABC123' }, '1234', 0)).toBe('ref:ABC123');
    const a = dedupeKey({ direction: 'debit', amount: 100, ref: null }, '1234', 10_000);
    expect(dedupeKey({ direction: 'debit', amount: 100, ref: null }, '1234', 40_000)).toBe(a);
    expect(dedupeKey({ direction: 'credit', amount: 100, ref: null }, '1234', 10_000)).not.toBe(a);
  });

  it('matches merchant rules on the merchant first', () => {
    expect(ruleCategory([{ keyword: 'swiggy', categoryId: 1 }], 'IND*SWIGGY', '')).toBe(1);
    expect(ruleCategory([{ keyword: 'swiggy', categoryId: 1 }], null, 'paid to swiggy')).toBe(1);
    expect(ruleCategory([{ keyword: 'swiggy', categoryId: 1 }], 'ZOMATO', 'x')).toBeNull();
  });

  it('applies the activation gate', () => {
    const m = { sender: 'AD-HDFCBK', body: SAMPLES[0]!.body, receivedAt: ACTIVATION - 1 };
    expect(classifySms(m, ctx)).toEqual({ action: 'skip', reason: 'before_activation' });
    expect(classifySms(m, { ...ctx, activationTs: null })).toEqual({ action: 'skip', reason: 'not_tracking' });
    expect(classifySms(m, { ...ctx, activationTs: null, ignoreActivation: true }).action).toBe('save');
  });
});

describe('ingest into the DB', () => {
  let db: AppDb;
  let hdfc: number;
  let sbi: number;
  const HDFC_SENT = 'Sent Rs.250.00 From HDFC Bank A/C *4821 To SWIGGY On 19/12/26 Ref 634512987654';

  beforeEach(async () => {
    const { client } = createTestSqlite();
    db = drizzle(client as never, { schema }) as unknown as AppDb;
    await migrate(db, migrations);
    seedIfNeeded(db, 1);
    setSetting(db, 'activation_ts', ACTIVATION);
    const add = (last4: string, type: 'bank' | 'card' = 'bank') =>
      db.insert(schema.accounts).values({ type, nickname: last4, last4, createdAt: 1 }).returning({ id: schema.accounts.id }).get().id;
    hdfc = add('4821');
    sbi = add('0417');
    add('9012', 'card');
  });

  it('saves once, even when the same SMS is read again (idempotent)', () => {
    const msg = { sender: 'AD-HDFCBK', body: HDFC_SENT, receivedAt: RECEIVED };
    const a = ingestSms(db, msg, 1);
    expect(a.status).toBe('saved');
    expect(ingestSms(db, msg, 2).status).toBe('duplicate');
    const rows = loadRows(db, { start: 0, end: IST(2027, 1, 1) });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: 'expense', amount: 25_000, merchant: 'SWIGGY', source: 'sms', needsReview: true });
    expect(rows[0]!.category?.name).toBe('Uncategorized');
    expect(needsReviewCount(db)).toBe(1);
  });

  it('uses merchant rules for the category', () => {
    const food = listCategories(db).find((c) => c.name === 'Food and dining')!;
    saveMerchantRule(db, 'swiggy', food.id, 1);
    ingestSms(db, { sender: 'AD-HDFCBK', body: HDFC_SENT, receivedAt: RECEIVED }, 1);
    const r = loadRows(db, { start: 0, end: IST(2027, 1, 1) })[0]!;
    expect(r.category?.id).toBe(food.id);
    expect(r.needsReview).toBe(false);
  });

  it('never saves OTPs, promos or ignored senders, and stores no SMS text', () => {
    const junk = ['otp', 'promo', 'balance', 'failed', 'reminder', 'card_payment_received', 'not_bank'];
    for (const s of SAMPLES.filter((x) => 'skip' in x.expect && junk.includes(x.expect.skip))) {
      ingestSms(db, { sender: s.sender, body: s.body, receivedAt: RECEIVED }, 1);
    }
    expect(db.select().from(schema.transactions).all()).toHaveLength(0);
    addIgnored(db, 'sender', 'HDFCBK');
    expect(ingestSms(db, { sender: 'AD-HDFCBK', body: HDFC_SENT, receivedAt: RECEIVED }, 1)).toEqual({
      status: 'skipped',
      reason: 'ignored_sender',
    });
  });

  it('saves a card bill as a bank → card transfer, not spending', () => {
    const body = 'Payment of Rs 10,000.00 towards your HDFC Bank Credit Card XX9012 debited from A/c XX4821 on 15-12-26. Ref 778812345678';
    ingestSms(db, { sender: 'AD-HDFCBK', body, receivedAt: RECEIVED }, 1);
    const r = loadRows(db, { start: 0, end: IST(2027, 1, 1) })[0]!;
    expect(r).toMatchObject({ kind: 'transfer', subtype: 'card_bill', amount: 1_000_000 });
    expect(r.account?.id).toBe(hdfc);
  });

  it('records a self-transfer once when both banks send an SMS', () => {
    const out = ingestSms(db, { sender: 'AD-HDFCBK', body: 'IMPS INR 20,000.00 sent from HDFC Bank A/c XX4821 to A/c XX0417 on 18-12-26', receivedAt: RECEIVED }, 1);
    expect(out.status).toBe('saved');
    const inSide = ingestSms(db, { sender: 'AD-SBIINB', body: 'Dear Customer, INR 20,000.00 credited to your A/c No XX0417 on 18Dec26 through IMPS', receivedAt: RECEIVED + 60_000 }, 2);
    expect(inSide.status).toBe('transfer_pair');
    const rows = loadRows(db, { start: 0, end: IST(2027, 1, 1) });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: 'transfer', subtype: 'self_transfer' });
    expect(rows[0]!.toAccount?.id).toBe(sbi);
  });

  it('links to a manual twin instead of counting twice', () => {
    const manual = db
      .insert(schema.transactions)
      .values({ kind: 'expense', amount: 25_000, occurredAt: IST(2026, 12, 19, 13), accountId: hdfc, source: 'manual', note: 'lunch', createdAt: 1, updatedAt: 1 })
      .returning({ id: schema.transactions.id })
      .get().id;
    const r = ingestSms(db, { sender: 'AD-HDFCBK', body: HDFC_SENT, receivedAt: IST(2026, 12, 19, 14) }, 3);
    expect(r).toMatchObject({ status: 'linked', manualId: manual });
    const rows = loadRows(db, { start: 0, end: IST(2027, 1, 1) });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.note).toBe('lunch');
    // Read again: still one visible row, and the hidden SMS row is not duplicated.
    expect(ingestSms(db, { sender: 'AD-HDFCBK', body: HDFC_SENT, receivedAt: IST(2026, 12, 19, 14) }, 4).status).toBe('duplicate');
    expect(db.select().from(schema.transactions).where(eq(schema.transactions.source, 'sms')).all()).toHaveLength(1);
  });

  it('skips SMS for accounts that are not added (owner rule, 2026-12-15)', () => {
    // Credit into an un-added ICICI account: not income.
    const r = ingestSms(db, { sender: 'AD-ICICIB', body: 'ICICI Bank Acct XX5678 credited with Rs 1.00 on 15-Dec-26; UPI:634512340000 from CUB', receivedAt: RECEIVED }, 1);
    expect(r).toEqual({ status: 'skipped', reason: 'unknown_account' });
    // No digits and no account keyword: can't tell which account, so skipped too.
    expect(ingestSms(db, { sender: 'AD-HDFCBK', body: 'Rs 300.00 debited to VPA kirana.store@okaxis on 11-12-26', receivedAt: RECEIVED }, 1)).toMatchObject({ status: 'skipped', reason: 'unknown_account' });
    expect(loadRows(db, { start: 0, end: IST(2027, 1, 1) })).toHaveLength(0);
  });

  it('matches an ICICI account saved as X + 3 digits, and exact digits win', () => {
    const icici = db.insert(schema.accounts).values({ type: 'bank', nickname: 'ICICI', last4: 'X888', createdAt: 1 }).returning({ id: schema.accounts.id }).get().id;
    const other = db.insert(schema.accounts).values({ type: 'bank', nickname: 'Other', last4: '4888', createdAt: 1 }).returning({ id: schema.accounts.id }).get().id;
    const a = classifySms({ sender: 'JD-ICICIB-S', body: 'ICICI Bank Account XX888 credited:Rs. 1.00 on 15-Dec-26. Info UPI-634500002222.', receivedAt: RECEIVED }, loadSmsContext(db));
    expect(a.action === 'save' && a.plan.accountId).toBe(icici);
    // A 4-digit "…4888" belongs to the account saved as 4888, not to X888.
    const b = classifySms({ sender: 'AD-HDFCBK', body: 'Rs 5.00 debited from A/c XX4888 on 15-12-26 to VPA shop@okaxis (UPI Ref No 634500003333)', receivedAt: RECEIVED }, loadSmsContext(db));
    expect(b.action === 'save' && b.plan.accountId).toBe(other);
  });

  it('reads City Union Bank SMS for an added account, and by its keyword', () => {
    expect(bankOfSender('AX-CUBANK-S')).toBe('CUB');
    const cub = db.insert(schema.accounts).values({ type: 'bank', nickname: 'CUB', last4: '6543', createdAt: 1 }).returning({ id: schema.accounts.id }).get().id;
    const r = ingestSms(db, { sender: 'AX-CUBANK-S', body: 'Your a/c no. XXXXXX6543 is debited for Rs.1.00 on 15-12-2026 and credited to a/c no. XXXXXX5678 (UPI Ref no 634500001111)', receivedAt: RECEIVED }, 1);
    expect(r.status).toBe('saved');
    expect(loadRows(db, { start: 0, end: IST(2027, 1, 1) })[0]).toMatchObject({ kind: 'expense', amount: 100 });
    expect(loadRows(db, { start: 0, end: IST(2027, 1, 1) })[0]!.account?.id).toBe(cub);
  });

  it('runs a catch-up batch and moves the checkpoint forward', () => {
    const msgs = SAMPLES.slice(0, 12).map((s, i) => ({ sender: s.sender, body: s.body, receivedAt: RECEIVED + i * 60_000 }));
    const first = ingestBatch(db, msgs, 1);
    expect(first.saved + first.linked).toBeGreaterThan(0);
    expect(getSettings(db).sms_checkpoint_ts).toBe(RECEIVED + 11 * 60_000);
    const again = ingestBatch(db, msgs, 2);
    expect(again.saved).toBe(0);
    expect(again.linked).toBe(0);
  });

  it('loads the context from settings, accounts, rules and ignored lists', () => {
    addIgnored(db, 'keyword', 'lottery');
    const c = loadSmsContext(db);
    expect(c.activationTs).toBe(ACTIVATION);
    expect(c.accounts.map((a) => a.last4)).toEqual(expect.arrayContaining(['4821', '0417', '9012']));
    expect(c.ignored).toEqual([{ type: 'keyword', pattern: 'lottery' }]);
    expect(c.categories.salary).not.toBeNull();
    expect(c.categories.refund).not.toBeNull();
  });
});
