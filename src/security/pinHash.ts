/**
 * How the app-lock PIN is kept (brief §5a).
 * - Only a salted slow hash is stored, never the PIN. PBKDF2-HMAC-SHA256, 16-byte random salt.
 * - The work factor is measured on the phone when the PIN is set so one check takes about
 *   `TARGET_MS` (owner chose ~0.5 s), and is stored with the hash so it can be raised later
 *   (the release APK moves to native code and ≥ 310k rounds; `needsUpgrade` reports when).
 * - Comparison is constant-time.
 * Storage (SecureStore / Android Keystore) lives in pinStore.ts; this file is pure.
 */
import { pbkdf2, pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';

import { isPinShape } from '@/domain/pin';

export const TARGET_MS = 500;
export const MIN_ROUNDS = 20_000;
/** Brief §5a minimum for PBKDF2-SHA256. */
export const BRIEF_ROUNDS = 310_000;
const PROBE_ROUNDS = 2_000;
const SALT_BYTES = 16;
const KEY_BYTES = 32;

export interface PinRecord {
  v: 1;
  alg: 'pbkdf2-sha256';
  rounds: number;
  salt: string;
  hash: string;
}

export interface PinDeps {
  randomBytes: (n: number) => Uint8Array;
  now: () => number;
}

/** How many rounds fit in `targetMs` on this phone, between MIN_ROUNDS and BRIEF_ROUNDS. */
export function calibrateRounds(deps: Pick<PinDeps, 'now'>, targetMs = TARGET_MS): number {
  const salt = new Uint8Array(SALT_BYTES);
  const t0 = deps.now();
  pbkdf2(sha256, '0000', salt, { c: PROBE_ROUNDS, dkLen: KEY_BYTES });
  const ms = Math.max(1, deps.now() - t0);
  return roundsFor(ms, targetMs);
}

export function roundsFor(probeMs: number, targetMs = TARGET_MS): number {
  const r = Math.round((PROBE_ROUNDS * targetMs) / Math.max(1, probeMs) / 1000) * 1000;
  return Math.min(BRIEF_ROUNDS, Math.max(MIN_ROUNDS, r));
}

async function derive(pin: string, salt: Uint8Array, rounds: number): Promise<Uint8Array> {
  return pbkdf2Async(sha256, utf8ToBytes(pin), salt, {
    c: rounds,
    dkLen: KEY_BYTES,
    asyncTick: 16,
  });
}

export async function hashPin(pin: string, rounds: number, deps: PinDeps): Promise<PinRecord> {
  if (!isPinShape(pin)) throw new Error('PIN must be 4 digits');
  const salt = deps.randomBytes(SALT_BYTES);
  const hash = await derive(pin, salt, rounds);
  return { v: 1, alg: 'pbkdf2-sha256', rounds, salt: bytesToHex(salt), hash: bytesToHex(hash) };
}

export async function verifyPin(pin: string, rec: PinRecord): Promise<boolean> {
  if (!isPinShape(pin)) return false;
  const got = await derive(pin, hexToBytes(rec.salt), rec.rounds);
  return constantTimeEqual(got, hexToBytes(rec.hash));
}

export function needsUpgrade(rec: PinRecord, wantRounds: number): boolean {
  return rec.rounds < wantRounds;
}

export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

/** Parses a stored record; anything malformed counts as "no PIN". */
export function parsePinRecord(raw: string | null): PinRecord | null {
  if (!raw) return null;
  try {
    const r = JSON.parse(raw) as Partial<PinRecord>;
    const hex = /^[0-9a-f]+$/;
    if (
      r.v === 1 &&
      r.alg === 'pbkdf2-sha256' &&
      Number.isInteger(r.rounds) &&
      (r.rounds ?? 0) >= 1 &&
      typeof r.salt === 'string' &&
      hex.test(r.salt) &&
      typeof r.hash === 'string' &&
      hex.test(r.hash) &&
      r.hash.length === KEY_BYTES * 2
    ) {
      return r as PinRecord;
    }
  } catch {
    // fall through
  }
  return null;
}
