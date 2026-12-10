/**
 * Money is always an integer number of paise. Never a float of rupees.
 * Format only at the UI edge (the <Money> component calls formatINR).
 */
export type Paise = number;

/** What every masked amount shows (privacy eye on). */
export const MASK = '₹ •••••';
/** The design uses the true minus sign (U+2212), not a hyphen. */
export const MINUS = '−';

/** Largest amount a user can type: 7 rupee digits + 2 decimals (₹99,99,999.99). */
export const MAX_INT_DIGITS = 7;
export const MAX_INPUT_PAISE: Paise = 9_999_999_99;

export function isPaise(n: unknown): n is Paise {
  return typeof n === 'number' && Number.isSafeInteger(n);
}

export function assertPaise(n: number): asserts n is Paise {
  if (!isPaise(n)) throw new TypeError(`Money must be an integer number of paise, got ${n}`);
}

/** Indian digit grouping of a whole-number string: 124500 → "1,24,500". */
export function groupIndian(digits: string): string {
  if (!/^\d+$/.test(digits)) throw new TypeError(`groupIndian expects digits, got "${digits}"`);
  if (digits.length <= 3) return digits;
  const last3 = digits.slice(-3);
  let rest = digits.slice(0, -3);
  const parts: string[] = [];
  while (rest.length > 2) {
    parts.unshift(rest.slice(-2));
    rest = rest.slice(0, -2);
  }
  if (rest) parts.unshift(rest);
  return `${parts.join(',')},${last3}`;
}

export type SignMode = 'auto' | 'plus' | 'minus' | 'none';

export interface FormatOptions {
  /**
   * auto: "−" only for negative values. plus/minus: force that sign (value is used as absolute).
   * none: no sign (transfers).
   */
  sign?: SignMode;
  /** Return the mask instead of the amount. */
  masked?: boolean;
}

/**
 * ₹ with Indian grouping; paise shown only when non-zero.
 * 34950 → "₹349.50", 12450000 → "₹1,24,500", -120000 → "−₹1,200".
 */
export function formatINR(paise: Paise, opts: FormatOptions = {}): string {
  assertPaise(paise);
  if (opts.masked) return MASK;
  const sign = opts.sign ?? 'auto';
  const abs = Math.abs(paise);
  const rupees = Math.floor(abs / 100);
  const rem = abs % 100;
  const body = `₹${groupIndian(String(rupees))}${rem ? `.${String(rem).padStart(2, '0')}` : ''}`;
  if (sign === 'none') return body;
  if (sign === 'plus') return abs === 0 ? body : `+${body}`;
  if (sign === 'minus') return abs === 0 ? body : `${MINUS}${body}`;
  return paise < 0 ? `${MINUS}${body}` : body;
}

export type AmountError = 'empty' | 'invalid' | 'zero' | 'too_large' | 'too_many_decimals';
export type ParseResult = { ok: true; paise: Paise } | { ok: false; error: AmountError };

/**
 * Parse what a user typed (or pasted) into paise, without floating point.
 * Accepts "349", "349.5", "₹1,24,500.50", "Rs. 2,000", "INR 75". Must be > 0,
 * at most 7 rupee digits and 2 decimals.
 */
export function parseAmountInput(input: string): ParseResult {
  const s = input
    .trim()
    .replace(/^(₹|rs\.?|inr)\s*/i, '')
    .replace(/[,\s]/g, '');
  if (s === '' || s === '.') return { ok: false, error: 'empty' };
  const m = /^(\d*)(?:\.(\d*))?$/.exec(s);
  if (!m) return { ok: false, error: 'invalid' };
  const intPart = (m[1] ?? '').replace(/^0+(?=\d)/, '');
  const decPart = m[2] ?? '';
  if (decPart.length > 2) return { ok: false, error: 'too_many_decimals' };
  if (intPart.replace(/^0+/, '').length > MAX_INT_DIGITS) return { ok: false, error: 'too_large' };
  const paise = Number(intPart || '0') * 100 + Number(decPart.padEnd(2, '0'));
  if (paise === 0) return { ok: false, error: 'zero' };
  return { ok: true, paise };
}

export type AmountKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '.' | 'del';

/**
 * The Add-entry amount keypad, same behaviour as the design:
 * one dot, max 2 decimals, max 7 rupee digits, a lone "0" is replaced by the next digit.
 */
export function applyAmountKey(current: string, key: AmountKey): string {
  if (key === 'del') return current.slice(0, -1);
  if (key === '.') return current.includes('.') ? current : `${current || '0'}.`;
  const [int = '', dec] = current.split('.');
  if (dec !== undefined) return dec.length < 2 ? current + key : current;
  if (int.length >= MAX_INT_DIGITS) return current;
  return (current === '0' ? '' : current) + key;
}

/** Live keypad display: "124500.5" → "1,24,500.5", "" → "0". Mirrors fmtAmt in the design. */
export function formatAmountDraft(draft: string): string {
  if (!draft) return '0';
  const [int = '', dec] = draft.split('.');
  const intDigits = int.replace(/^0+(?=\d)/, '') || '0';
  return groupIndian(intDigits) + (dec !== undefined ? `.${dec}` : '');
}
