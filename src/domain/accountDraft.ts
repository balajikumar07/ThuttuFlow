/**
 * Onboarding 1C account drafts: what the user types before it is saved.
 * Hard rule: only the last 4 digits are ever kept, never a full account or card number.
 */
import { Platform } from 'react-native';

import { parseAmountInput, type Paise } from './money';

export type DraftType = 'bank' | 'card';

export interface AccountDraft {
  key: string;
  type: DraftType;
  nickname: string;
  last4: string;
  /** Raw text of the credit limit, cards only. */
  limit: string;
  /** Statement ("billing") day 1–31, cards only. */
  billingDay: number | null;
}

export const NICKNAME_MAX = 24;

export function newDraft(key: string, type: DraftType = 'bank'): AccountDraft {
  return { key, type, nickname: '', last4: '', limit: '', billingDay: null };
}

/** A key not used by any draft: "d" + (highest number in use + 1). */
export function nextDraftKey(drafts: readonly AccountDraft[]): string {
  const max = drafts.reduce((m, d) => {
    const n = /^d(\d+)$/.exec(d.key);
    return n ? Math.max(m, Number(n[1])) : m;
  }, -1);
  return `d${max + 1}`;
}

/**
 * The account's last digits as the bank's SMS shows them: 4 digits ("4821"), or "X" and 3
 * digits ("X123") for banks whose SMS show only 3 (ICICI). Nothing past that is kept, so a
 * pasted full number never survives.
 */
export function sanitizeLast4(input: string): string {
  const s = input.toUpperCase().replace(/\*/g, 'X').replace(/[^0-9X]/g, '');
  if (s.startsWith('X')) return `X${s.replace(/\D/g, '').slice(0, 3)}`;
  return s.replace(/\D/g, '').slice(0, 4);
}

/**
 * Digits and letters, so "X" can be typed. On Android "visible-password" is the plain
 * keyboard with a number row and no suggestions (nothing typed is learned by the keyboard).
 */
export const LAST4_KEYBOARD = Platform.OS === 'android' ? 'visible-password' : 'default';

export const LAST4_RE = /^(?:\d{4}|X\d{3})$/;

export function isValidLast4(v: string): boolean {
  return LAST4_RE.test(v);
}

/** Digits and one dot, for the limit field. */
export function sanitizeLimit(input: string): string {
  const clean = input.replace(/[^\d.]/g, '');
  const [whole = '', ...rest] = clean.split('.');
  return rest.length ? `${whole}.${rest.join('')}` : whole;
}

export function isBlank(d: AccountDraft): boolean {
  return !d.nickname.trim() && !d.last4 && !d.limit && d.billingDay === null;
}

export type DraftField = 'nickname' | 'last4' | 'limit' | 'billingDay';
export type DraftErrors = Partial<Record<DraftField, DraftErrorCode>>;
export type DraftErrorCode = 'required' | 'last4' | 'limit' | 'billingDay';

export interface ValidAccount {
  type: DraftType;
  nickname: string;
  last4: string;
  creditLimit: Paise | null;
  statementDay: number | null;
}

/** Blank drafts are skipped. A started draft must be complete. */
export function validateDraft(
  d: AccountDraft,
): { ok: true; value: ValidAccount | null } | { ok: false; errors: DraftErrors } {
  if (isBlank(d)) return { ok: true, value: null };
  const errors: DraftErrors = {};
  const nickname = d.nickname.trim().slice(0, NICKNAME_MAX);
  if (!nickname) errors.nickname = 'required';
  if (!isValidLast4(d.last4)) errors.last4 = 'last4';

  let creditLimit: Paise | null = null;
  let statementDay: number | null = null;
  if (d.type === 'card') {
    if (d.limit.trim()) {
      const p = parseAmountInput(d.limit);
      if (p.ok) creditLimit = p.paise;
      else errors.limit = 'limit';
    }
    if (d.billingDay === null) errors.billingDay = 'required';
    else if (!Number.isInteger(d.billingDay) || d.billingDay < 1 || d.billingDay > 31)
      errors.billingDay = 'billingDay';
    else statementDay = d.billingDay;
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { type: d.type, nickname, last4: d.last4, creditLimit, statementDay } };
}

export function validateDrafts(
  drafts: readonly AccountDraft[],
): { ok: true; accounts: ValidAccount[] } | { ok: false; errors: Record<string, DraftErrors> } {
  const accounts: ValidAccount[] = [];
  const errors: Record<string, DraftErrors> = {};
  for (const d of drafts) {
    const r = validateDraft(d);
    if (!r.ok) errors[d.key] = r.errors;
    else if (r.value) accounts.push(r.value);
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, accounts };
}

/** Reads saved drafts back. Anything malformed is dropped; last 4 is re-sanitized. */
export function parseDrafts(json: string): AccountDraft[] {
  if (!json) return [];
  try {
    const raw: unknown = JSON.parse(json);
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((x: Partial<AccountDraft>, i): AccountDraft[] => {
      if (!x || (x.type !== 'bank' && x.type !== 'card')) return [];
      const day = typeof x.billingDay === 'number' ? x.billingDay : null;
      return [
        {
          key: typeof x.key === 'string' && x.key ? x.key : `d${i}`,
          type: x.type,
          nickname: typeof x.nickname === 'string' ? x.nickname.slice(0, NICKNAME_MAX) : '',
          last4: sanitizeLast4(typeof x.last4 === 'string' ? x.last4 : ''),
          limit: sanitizeLimit(typeof x.limit === 'string' ? x.limit : ''),
          billingDay: day !== null && day >= 1 && day <= 31 ? day : null,
        },
      ];
    });
  } catch {
    return [];
  }
}

/** 1 → "1st", 2 → "2nd", 11 → "11th", 22 → "22nd". */
export function ordinal(n: number): string {
  const t = n % 100;
  if (t >= 11 && t <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
}
