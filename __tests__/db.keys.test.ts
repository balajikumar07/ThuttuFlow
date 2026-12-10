import {
  bytesToHex,
  DB_KEY_BYTES,
  isPlainSqliteHeader,
  isValidKeyHex,
  keyPragma,
} from '@/db/keyUtils';
import { decodeSetting, decodeSettings, DEFAULT_SETTINGS } from '@/db/settingsKeys';

describe('database key helpers', () => {
  it('encodes 32 random bytes as 64 lowercase hex chars', () => {
    const bytes = Uint8Array.from({ length: DB_KEY_BYTES }, (_, i) => (i * 37 + 5) % 256);
    const hex = bytesToHex(bytes);
    expect(hex).toHaveLength(64);
    expect(isValidKeyHex(hex)).toBe(true);
    expect(bytesToHex(Uint8Array.from([0, 15, 255]))).toBe('000fff');
  });

  it('rejects anything that is not exactly a 32-byte hex key', () => {
    expect(isValidKeyHex(null)).toBe(false);
    expect(isValidKeyHex('')).toBe(false);
    expect(isValidKeyHex('ab'.repeat(31))).toBe(false);
    expect(isValidKeyHex('AB'.repeat(32))).toBe(false);
    expect(isValidKeyHex(`${'a'.repeat(62)}'"`)).toBe(false);
  });

  it('builds the SQLCipher raw-key pragma and refuses injection', () => {
    const hex = 'a1'.repeat(32);
    expect(keyPragma(hex)).toBe(`PRAGMA key = "x'${hex}'";`);
    expect(() => keyPragma(`x'; DROP TABLE accounts; --`)).toThrow();
  });

  it('recognises a plain SQLite header (unencrypted file)', () => {
    const plain = new TextEncoder().encode('SQLite format 3\u0000rest');
    expect(isPlainSqliteHeader(plain)).toBe(true);
    const random = Uint8Array.from({ length: 16 }, (_, i) => (i * 91 + 7) % 256);
    expect(isPlainSqliteHeader(random)).toBe(false);
    expect(isPlainSqliteHeader(new Uint8Array(4))).toBe(false);
  });
});

describe('settings decoding', () => {
  it('falls back to defaults for missing or corrupt values', () => {
    expect(decodeSettings([])).toEqual(DEFAULT_SETTINGS);
    expect(decodeSetting('theme', 'purple')).toBe('ocean');
    expect(decodeSetting('mode', 'night')).toBe('system');
    expect(decodeSetting('auto_lock', '10m')).toBe('immediate');
    expect(decodeSetting('onboarded', 'yes')).toBe(false);
    expect(decodeSetting('block_screenshots', 'maybe')).toBe(true);
    expect(decodeSetting('activation_ts', 'abc')).toBeNull();
  });

  it('reads valid stored values', () => {
    expect(
      decodeSettings([
        { key: 'theme', value: 'heritage' },
        { key: 'mode', value: 'dark' },
        { key: 'mask_default', value: 'true' },
        { key: 'auto_lock', value: '5m' },
        { key: 'activation_ts', value: '1796000000000' },
        { key: 'unknown_key', value: 'ignored' },
      ]),
    ).toMatchObject({
      theme: 'heritage',
      mode: 'dark',
      mask_default: true,
      auto_lock: '5m',
      activation_ts: 1796000000000,
    });
  });
});
