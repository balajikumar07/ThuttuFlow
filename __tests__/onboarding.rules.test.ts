/// <reference types="node" />
import { randomBytes } from 'node:crypto';

import {
  isBlank,
  newDraft,
  nextDraftKey,
  ordinal,
  parseDrafts,
  sanitizeLast4,
  sanitizeLimit,
  validateDraft,
  validateDrafts,
} from '@/domain/accountDraft';
import { formatDateTimeIST } from '@/domain/dates';
import { PIN_SETUP_START, pinSetupReducer, pinWeakness, type PinSetupKey } from '@/domain/pin';
import { decodeSetting, DEFAULT_SETTINGS } from '@/db/settingsKeys';
import {
  BRIEF_ROUNDS,
  constantTimeEqual,
  hashPin,
  MIN_ROUNDS,
  needsUpgrade,
  parsePinRecord,
  roundsFor,
  verifyPin,
} from '@/security/pinHash';

const press = (keys: string) =>
  [...keys].reduce((s, k) => pinSetupReducer(s, k as PinSetupKey), PIN_SETUP_START);

describe('PIN rules', () => {
  it('rejects 1234 and any repeated digit', () => {
    expect(pinWeakness('1234')).toBe('easy');
    expect(pinWeakness('0000')).toBe('repeated');
    expect(pinWeakness('7777')).toBe('repeated');
    expect(pinWeakness('2580')).toBeNull();
    expect(pinWeakness('1123')).toBeNull();
  });

  it('enter then confirm gives the PIN', () => {
    const s = press('25802580');
    expect(s.done).toBe('2580');
    expect(s.first).toBe('');
  });

  it('blocks a weak PIN before the confirm step', () => {
    const s = press('1234');
    expect(s.stage).toBe('enter');
    expect(s.error).toEqual({ kind: 'weak', pin: '1234', weakness: 'easy' });
    expect(s.shake).toBe(1);
    const next = pinSetupReducer(s, '9');
    expect(next.error).toBeNull();
    expect(next.digits).toBe('9');
  });

  it('a mismatch shakes, clears and starts again at Enter', () => {
    const s = press('25802581');
    expect(s.error).toEqual({ kind: 'mismatch' });
    expect(s.stage).toBe('enter');
    expect(s.first).toBe('');
    expect(s.digits).toBe('');
    expect(s.done).toBeNull();
    expect(press('2580258136913691').done).toBe('3691');
  });

  it('delete removes the last digit and ignores extra keys once done', () => {
    expect(press('258').digits).toBe('258');
    expect(pinSetupReducer(press('258'), 'del').digits).toBe('25');
    const done = press('25802580');
    expect(pinSetupReducer(done, '1')).toBe(done);
  });
});

describe('PIN hash', () => {
  const deps = { randomBytes: (n: number) => new Uint8Array(randomBytes(n)), now: () => 0 };

  it('stores only a salted hash and verifies the right PIN', async () => {
    const rec = await hashPin('2580', 1000, deps);
    expect(JSON.stringify(rec)).not.toContain('2580');
    expect(rec.salt).toHaveLength(32);
    expect(rec.hash).toHaveLength(64);
    await expect(verifyPin('2580', rec)).resolves.toBe(true);
    await expect(verifyPin('2581', rec)).resolves.toBe(false);
    await expect(verifyPin('abc', rec)).resolves.toBe(false);
  });

  it('uses a fresh salt each time', async () => {
    const a = await hashPin('2580', 1000, deps);
    const b = await hashPin('2580', 1000, deps);
    expect(a.salt).not.toBe(b.salt);
    expect(a.hash).not.toBe(b.hash);
  });

  it('refuses to hash something that is not 4 digits', async () => {
    await expect(hashPin('12345', 1000, deps)).rejects.toThrow();
  });

  it('tunes rounds to about the target time, within limits', () => {
    expect(roundsFor(10)).toBe(100_000); // 2000 rounds in 10 ms → 500 ms ≈ 100k
    expect(roundsFor(1000)).toBe(MIN_ROUNDS); // very slow phone: floor
    expect(roundsFor(0.1)).toBe(BRIEF_ROUNDS); // very fast phone: cap at the brief's 310k
    expect(
      needsUpgrade(
        { v: 1, alg: 'pbkdf2-sha256', rounds: 50_000, salt: '00', hash: '00' },
        BRIEF_ROUNDS,
      ),
    ).toBe(true);
  });

  it('compares in constant time and rejects malformed records', () => {
    expect(constantTimeEqual(Uint8Array.of(1, 2), Uint8Array.of(1, 2))).toBe(true);
    expect(constantTimeEqual(Uint8Array.of(1, 2), Uint8Array.of(1, 3))).toBe(false);
    expect(constantTimeEqual(Uint8Array.of(1), Uint8Array.of(1, 2))).toBe(false);
    expect(parsePinRecord(null)).toBeNull();
    expect(parsePinRecord('not json')).toBeNull();
    expect(parsePinRecord(JSON.stringify({ v: 1, alg: 'md5' }))).toBeNull();
  });
});

describe('1C account drafts', () => {
  it('keeps only 4 digits, even if a full number is pasted', () => {
    expect(sanitizeLast4('5010 0012 3448 21')).toBe('5010');
    expect(sanitizeLast4('48a2-1')).toBe('4821');
    // "X" + 3 digits, as a 3-digit bank's SMS shows it ("XX123", "*123" → "X123").
    expect(sanitizeLast4('x123')).toBe('X123');
    expect(sanitizeLast4('XX1234')).toBe('X123');
    expect(sanitizeLast4('*123')).toBe('X123');
    expect(sanitizeLimit('₹50,000.5.0')).toBe('50000.50');
  });

  it('skips blank drafts so Continue works with zero accounts', () => {
    expect(isBlank(newDraft('d0'))).toBe(true);
    expect(validateDrafts([newDraft('d0')])).toEqual({ ok: true, accounts: [] });
  });

  it('a bank account needs a nickname and exactly 4 digits', () => {
    const d = { ...newDraft('d0'), nickname: '  Salary Bank ', last4: '482' };
    expect(validateDraft(d)).toEqual({ ok: false, errors: { last4: 'last4' } });
    expect(validateDraft({ ...d, last4: '4821' })).toEqual({
      ok: true,
      value: {
        type: 'bank',
        nickname: 'Salary Bank',
        last4: '4821',
        creditLimit: null,
        statementDay: null,
      },
    });
  });

  it('a card needs a billing date; the limit is optional but must be valid', () => {
    const c = { ...newDraft('d1', 'card'), nickname: 'Coral Card', last4: '9012' };
    expect(validateDraft(c)).toEqual({ ok: false, errors: { billingDay: 'required' } });
    expect(validateDraft({ ...c, billingDay: 15, limit: '50000' })).toEqual({
      ok: true,
      value: {
        type: 'card',
        nickname: 'Coral Card',
        last4: '9012',
        creditLimit: 5_000_000,
        statementDay: 15,
      },
    });
    expect(validateDraft({ ...c, billingDay: 15, limit: '0' })).toMatchObject({
      ok: false,
      errors: { limit: 'limit' },
    });
  });

  it('restores saved drafts safely', () => {
    const saved = JSON.stringify([
      { key: 'd3', type: 'card', nickname: 'Coral', last4: '901299', limit: '5x0', billingDay: 40 },
      { type: 'other' },
      'junk',
    ]);
    expect(parseDrafts(saved)).toEqual([
      { key: 'd3', type: 'card', nickname: 'Coral', last4: '9012', limit: '50', billingDay: null },
    ]);
    expect(parseDrafts('{bad')).toEqual([]);
    expect(nextDraftKey(parseDrafts(saved))).toBe('d4');
    expect(nextDraftKey([])).toBe('d0');
  });

  it('writes billing days as ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 15, 21, 22, 23, 31].map(ordinal)).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '11th',
      '12th',
      '13th',
      '15th',
      '21st',
      '22nd',
      '23rd',
      '31st',
    ]);
  });
});

describe('onboarding settings', () => {
  it('step resumes only within 1–4', () => {
    expect(DEFAULT_SETTINGS.onboarding_step).toBe(1);
    expect(decodeSetting('onboarding_step', '3')).toBe(3);
    expect(decodeSetting('onboarding_step', '9')).toBe(1);
    expect(decodeSetting('onboarding_step', 'x')).toBe(1);
    expect(decodeSetting('onboarding_draft', '[1]')).toBe('[1]');
  });

  it('shows the activation time in IST', () => {
    // 2026-12-02 05:00 UTC = 10:30 AM IST
    expect(formatDateTimeIST(Date.UTC(2026, 11, 2, 5, 0))).toBe('Dec 2, 2026 • 10:30 AM');
    expect(formatDateTimeIST(Date.UTC(2026, 11, 2, 18, 35))).toBe('Dec 3, 2026 • 12:05 AM');
  });
});
