/**
 * Wrong-PIN lockout (brief §5a): after 5 wrong PINs pause 30 s; each further wrong set of 5
 * pauses longer (1 m, 5 m, 15 m). A correct PIN resets everything. Data is never wiped.
 */
export const MAX_FAILS = 5;
export const PAUSES_MS = [30_000, 60_000, 300_000, 900_000] as const;

export interface LockState {
  fails: number;
  /** How many pauses have happened since the last correct PIN. */
  level: number;
  until: number | null;
}

export const LOCK_CLEAR: LockState = { fails: 0, level: 0, until: null };

function pauseFor(level: number): number {
  return PAUSES_MS[Math.min(level, PAUSES_MS.length - 1)] ?? PAUSES_MS[0];
}

export function registerFailure(s: LockState, now: number): LockState {
  const fails = s.fails + 1;
  if (fails < MAX_FAILS) return { ...s, fails };
  return { fails: 0, level: s.level + 1, until: now + pauseFor(s.level) };
}

export function isLockedOut(s: LockState, now: number): boolean {
  return s.until !== null && now < s.until;
}

export function remainingMs(s: LockState, now: number): number {
  return s.until === null ? 0 : Math.max(0, s.until - now);
}

/** The pause that the next full set of wrong PINs would cause. */
export function nextPauseMs(s: LockState): number {
  return pauseFor(s.level);
}

/** 28_000 → "0:28", 65_000 → "1:05". Rounds up so it never shows 0:00 while locked. */
export function formatCountdown(ms: number): string {
  const total = Math.ceil(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** 30_000 → "30 seconds", 60_000 → "1 minute", 300_000 → "5 minutes". */
export function formatPause(ms: number): string {
  if (ms < 60_000) return `${Math.round(ms / 1000)} seconds`;
  const m = Math.round(ms / 60_000);
  return `${m} minute${m === 1 ? '' : 's'}`;
}

/** Auto-lock (setting) after the app has been in the background this long. */
export function autoLockMs(setting: 'immediate' | '1m' | '5m'): number {
  return setting === 'immediate' ? 0 : setting === '1m' ? 60_000 : 300_000;
}

export function shouldLockOnResume(
  backgroundedAt: number | null,
  now: number,
  setting: 'immediate' | '1m' | '5m',
): boolean {
  if (backgroundedAt === null) return false;
  return now - backgroundedAt >= autoLockMs(setting);
}
