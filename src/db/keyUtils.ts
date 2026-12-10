/** Pure helpers for the database key and file header. Tested in __tests__/db.keys.test.ts. */

export const DB_KEY_BYTES = 32;

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (const b of bytes) out += b.toString(16).padStart(2, '0');
  return out;
}

export function isValidKeyHex(hex: string | null | undefined): hex is string {
  return typeof hex === 'string' && new RegExp(`^[0-9a-f]{${DB_KEY_BYTES * 2}}$`).test(hex);
}

/** SQLCipher raw-key PRAGMA. The hex is validated so nothing else can reach the SQL. */
export function keyPragma(hex: string): string {
  if (!isValidKeyHex(hex)) throw new Error('Invalid database key');
  return `PRAGMA key = "x'${hex}'";`;
}

/** Every unencrypted SQLite file starts with these 16 bytes. */
const PLAIN_HEADER = 'SQLite format 3\u0000';

export function isPlainSqliteHeader(bytes: Uint8Array): boolean {
  if (bytes.length < 16) return false;
  for (let i = 0; i < 16; i++) {
    if (bytes[i] !== PLAIN_HEADER.charCodeAt(i)) return false;
  }
  return true;
}
