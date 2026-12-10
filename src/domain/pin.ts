/**
 * App-lock PIN rules and the "Create your PIN" flow (brief §5a, frames 1B / 0F / 7F).
 * Pure logic, no storage: see src/security/pinHash.ts for how a PIN is kept.
 */
export const PIN_LENGTH = 4;

export type PinWeakness = 'easy' | 'repeated';

/** Rejects 1234 and any single repeated digit (0000, 1111 …). */
export function pinWeakness(pin: string): PinWeakness | null {
  if (pin === '1234') return 'easy';
  if (/^(\d)\1+$/.test(pin)) return 'repeated';
  return null;
}

export function isPinShape(pin: string): boolean {
  return new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin);
}

export type PinSetupKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'del';

export interface PinSetupState {
  stage: 'enter' | 'confirm';
  /** The first entry, kept only until the confirm step finishes. */
  first: string;
  digits: string;
  error: null | { kind: 'weak'; pin: string; weakness: PinWeakness } | { kind: 'mismatch' };
  /** Bumped on every error so the dots shake again. */
  shake: number;
  /** The confirmed PIN, once both entries match. */
  done: string | null;
}

export const PIN_SETUP_START: PinSetupState = {
  stage: 'enter',
  first: '',
  digits: '',
  error: null,
  shake: 0,
  done: null,
};

/**
 * One key press. Weak PINs are blocked before the confirm step; a mismatch shakes, clears and
 * starts again at Enter.
 */
export function pinSetupReducer(s: PinSetupState, key: PinSetupKey): PinSetupState {
  if (s.done) return s;
  if (key === 'del') return { ...s, digits: s.digits.slice(0, -1), error: null };
  if (s.digits.length >= PIN_LENGTH) return s;

  const digits = s.digits + key;
  const base = { ...s, digits, error: null };
  if (digits.length < PIN_LENGTH) return base;

  if (s.stage === 'enter') {
    const weakness = pinWeakness(digits);
    if (weakness) {
      return {
        ...base,
        digits: '',
        error: { kind: 'weak', pin: digits, weakness },
        shake: s.shake + 1,
      };
    }
    return { ...base, stage: 'confirm', first: digits, digits: '' };
  }
  if (digits === s.first) return { ...base, first: '', digits: '', done: digits };
  return {
    ...PIN_SETUP_START,
    error: { kind: 'mismatch' },
    shake: s.shake + 1,
  };
}
