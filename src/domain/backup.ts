/**
 * Encrypted backup file (.thuttu), brief §8. Pure: no files, no DB.
 *
 *   "TFBK" | u32 header length (big-endian) | header JSON (UTF-8) | AES-256-GCM(gzip(JSON payload))
 *
 * - Key: PBKDF2-HMAC-SHA256(password, 16-byte random salt, rounds stored in the header), 32 bytes.
 * - 12-byte random nonce. The magic, length and header bytes are the GCM associated data, so
 *   any change to the header (hint, rounds, schema) makes decryption fail.
 * - The header is readable without the password: date, app version, schema, KDF and the hint.
 *   It holds no counts or amounts.
 * - A wrong password and a damaged file look the same to GCM; both report 'password'.
 */
import { gcm } from '@noble/ciphers/aes.js';
import { pbkdf2, pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';
import { gunzipSync, gzipSync, strFromU8 } from 'fflate';

export const BACKUP_MAGIC = 'TFBK';
export const BACKUP_FORMAT = 1;
export const BACKUP_MIN_ROUNDS = 100_000;
export const BACKUP_MAX_ROUNDS = 600_000;
const PROBE_ROUNDS = 2_000;
const SALT_BYTES = 16;
const NONCE_BYTES = 12;
const KEY_BYTES = 32;
const MAX_HEADER = 8 * 1024;
export const HINT_MAX = 60;

export interface BackupHeader {
  format: 1;
  app: 'Thuttu Flow';
  appVersion: string;
  /** Number of DB migrations the data was written with. */
  schema: number;
  createdAt: number;
  kdf: { alg: 'pbkdf2-sha256'; rounds: number; salt: string };
  nonce: string;
  hint: string;
}

export interface BackupPayload {
  /** Table name → rows as Drizzle returns them. */
  tables: Record<string, Record<string, unknown>[]>;
  settings: Record<string, string>;
}

export type BackupErrorCode = 'not_backup' | 'newer' | 'password' | 'damaged';

export class BackupError extends Error {
  constructor(readonly code: BackupErrorCode) {
    super(code);
    this.name = 'BackupError';
  }
}

export interface EncryptOptions {
  password: string;
  hint: string;
  rounds: number;
  createdAt: number;
  appVersion: string;
  schema: number;
  randomBytes: (n: number) => Uint8Array;
}

/** Rounds that take about `targetMs` here, measured with a short probe. */
export function backupRoundsFor(probeMs: number, targetMs = 1500): number {
  const r = Math.round((PROBE_ROUNDS * targetMs) / Math.max(1, probeMs) / 1000) * 1000;
  return Math.min(BACKUP_MAX_ROUNDS, Math.max(BACKUP_MIN_ROUNDS, r));
}

export function calibrateBackupRounds(now: () => number): number {
  const t0 = now();
  pbkdf2(sha256, 'probe-password', new Uint8Array(SALT_BYTES), { c: PROBE_ROUNDS, dkLen: KEY_BYTES });
  return backupRoundsFor(now() - t0);
}

function deriveKey(password: string, salt: Uint8Array, rounds: number): Promise<Uint8Array> {
  return pbkdf2Async(sha256, utf8ToBytes(password), salt, { c: rounds, dkLen: KEY_BYTES, asyncTick: 16 });
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

function u32(n: number): Uint8Array {
  return new Uint8Array([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
}

export async function encryptBackup(payload: BackupPayload, o: EncryptOptions): Promise<Uint8Array> {
  const salt = o.randomBytes(SALT_BYTES);
  const nonce = o.randomBytes(NONCE_BYTES);
  const header: BackupHeader = {
    format: BACKUP_FORMAT,
    app: 'Thuttu Flow',
    appVersion: o.appVersion,
    schema: o.schema,
    createdAt: o.createdAt,
    kdf: { alg: 'pbkdf2-sha256', rounds: o.rounds, salt: bytesToHex(salt) },
    nonce: bytesToHex(nonce),
    hint: o.hint.trim().slice(0, HINT_MAX),
  };
  const headBytes = utf8ToBytes(JSON.stringify(header));
  const prefix = concat(utf8ToBytes(BACKUP_MAGIC), u32(headBytes.length), headBytes);
  const key = await deriveKey(o.password, salt, o.rounds);
  const plain = gzipSync(utf8ToBytes(JSON.stringify(payload)), { level: 6 });
  const sealed = gcm(key, nonce, prefix).encrypt(plain);
  key.fill(0);
  return concat(prefix, sealed);
}

function split(bytes: Uint8Array): { header: BackupHeader; prefix: Uint8Array; sealed: Uint8Array } {
  if (bytes.length < 8 || strFromU8(bytes.subarray(0, 4)) !== BACKUP_MAGIC) {
    throw new BackupError('not_backup');
  }
  const len = ((bytes[4]! << 24) | (bytes[5]! << 16) | (bytes[6]! << 8) | bytes[7]!) >>> 0;
  if (len === 0 || len > MAX_HEADER || 8 + len >= bytes.length) throw new BackupError('damaged');
  let header: BackupHeader;
  try {
    header = JSON.parse(strFromU8(bytes.subarray(8, 8 + len))) as BackupHeader;
  } catch {
    throw new BackupError('damaged');
  }
  const ok =
    header &&
    header.format === BACKUP_FORMAT &&
    header.kdf?.alg === 'pbkdf2-sha256' &&
    Number.isInteger(header.kdf.rounds) &&
    header.kdf.rounds >= 1_000 &&
    header.kdf.rounds <= 5_000_000 &&
    /^[0-9a-f]{32}$/.test(header.kdf.salt) &&
    /^[0-9a-f]{24}$/.test(header.nonce) &&
    Number.isInteger(header.schema) &&
    Number.isFinite(header.createdAt);
  if (!ok) throw new BackupError(header?.format > BACKUP_FORMAT ? 'newer' : 'damaged');
  return { header, prefix: bytes.subarray(0, 8 + len), sealed: bytes.subarray(8 + len) };
}

/** Reads the plain header (no password). Throws BackupError. */
export function readBackupHeader(bytes: Uint8Array): BackupHeader {
  return split(bytes).header;
}

/**
 * Decrypts and checks the payload. `maxSchema` is this app's migration count: a backup made by
 * a newer app version is refused instead of being half-restored.
 */
export async function decryptBackup(
  bytes: Uint8Array,
  password: string,
  maxSchema: number,
): Promise<{ header: BackupHeader; payload: BackupPayload }> {
  const { header, prefix, sealed } = split(bytes);
  if (header.schema > maxSchema) throw new BackupError('newer');
  const key = await deriveKey(password, hexToBytes(header.kdf.salt), header.kdf.rounds);
  let plain: Uint8Array;
  try {
    plain = gcm(key, hexToBytes(header.nonce), prefix).decrypt(sealed);
  } catch {
    throw new BackupError('password');
  } finally {
    key.fill(0);
  }
  let payload: BackupPayload;
  try {
    payload = JSON.parse(strFromU8(gunzipSync(plain))) as BackupPayload;
  } catch {
    throw new BackupError('damaged');
  }
  if (!payload || typeof payload.tables !== 'object' || typeof payload.settings !== 'object') {
    throw new BackupError('damaged');
  }
  return { header, payload };
}
