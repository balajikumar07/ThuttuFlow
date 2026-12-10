/**
 * Encrypted database open (brief §5a).
 * - The SQLCipher key is 32 random bytes made on first launch and kept in SecureStore
 *   (Android Keystore). It is NOT derived from the PIN, so a forgotten PIN never loses data.
 * - If a database file exists but the key is gone, we stop with an error and never
 *   create a new database over the old one.
 */
import { drizzle, type ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import { isRunningInExpoGo } from 'expo';
import { getRandomBytes } from 'expo-crypto';
import { File } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import {
  defaultDatabaseDirectory,
  deleteDatabaseSync,
  openDatabaseSync,
  type SQLiteDatabase,
} from 'expo-sqlite';

import {
  bytesToHex,
  DB_KEY_BYTES,
  isPlainSqliteHeader,
  isValidKeyHex,
  keyPragma,
} from './keyUtils';
import migrations from './migrations/migrations';
import * as schema from './schema';
import { seedIfNeeded } from './seed';
import { DB_NAME, DEV_DB_NAME, dbModeFor, type DbMode } from './dbMode';

export { DB_NAME, DEV_DB_NAME, type DbMode };
const KEY_ITEM = 'tf.db.key.v1';
const SECURE_OPTS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export type AppDb = ExpoSQLiteDatabase<typeof schema>;

export type DbErrorCode = 'key_missing' | 'no_sqlcipher' | 'wrong_key' | 'migration_failed';

export class DbOpenError extends Error {
  constructor(
    public code: DbErrorCode,
    cause?: unknown,
  ) {
    super(`Database open failed: ${code}`);
    this.name = 'DbOpenError';
    if (cause !== undefined) (this as { cause?: unknown }).cause = cause;
  }
}

export interface OpenedDb {
  sqlite: SQLiteDatabase;
  db: AppDb;
  mode: DbMode;
}

function toFileUri(p: string): string {
  return p.startsWith('file://') ? p : `file://${p}`;
}

function dbFile(): File {
  return new File(toFileUri(String(defaultDatabaseDirectory)), DB_NAME);
}

async function getOrCreateKey(): Promise<string> {
  const existing = await SecureStore.getItemAsync(KEY_ITEM, SECURE_OPTS);
  if (isValidKeyHex(existing)) return existing;
  if (dbFile().exists) throw new DbOpenError('key_missing');
  const hex = bytesToHex(getRandomBytes(DB_KEY_BYTES));
  await SecureStore.setItemAsync(KEY_ITEM, hex, SECURE_OPTS);
  return hex;
}

/** Opens the right database for where the app is running (see dbMode.ts). */
export function openDb(): Promise<OpenedDb> {
  return dbModeFor(isRunningInExpoGo()) === 'dev-plain' ? openDevPlainDb() : openEncryptedDb();
}

export async function openEncryptedDb(): Promise<OpenedDb> {
  const key = await getOrCreateKey();
  const sqlite = openDatabaseSync(DB_NAME, { enableChangeListener: true });
  sqlite.execSync(keyPragma(key));

  const cipher = sqlite.getFirstSync<{ cipher_version: string }>('PRAGMA cipher_version;');
  if (!cipher?.cipher_version) {
    sqlite.closeSync();
    throw new DbOpenError('no_sqlcipher');
  }
  try {
    sqlite.getFirstSync('SELECT count(*) FROM sqlite_master;');
  } catch (e) {
    sqlite.closeSync();
    throw new DbOpenError('wrong_key', e);
  }
  return finishOpen(sqlite, 'encrypted');
}

/** Expo Go only: plain SQLite in a separate file. For fake test data, never real data. */
async function openDevPlainDb(): Promise<OpenedDb> {
  const sqlite = openDatabaseSync(DEV_DB_NAME, { enableChangeListener: true });
  return finishOpen(sqlite, 'dev-plain');
}

async function finishOpen(sqlite: SQLiteDatabase, mode: DbMode): Promise<OpenedDb> {
  sqlite.execSync('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
  const db = drizzle(sqlite, { schema });
  try {
    await migrate(db, migrations);
  } catch (e) {
    throw new DbOpenError('migration_failed', e);
  }
  seedIfNeeded(db);
  return { sqlite, db, mode };
}

export interface EncryptionCheck {
  cipherVersion: string | null;
  /** true when the first 16 bytes of the file are NOT the plain "SQLite format 3" header. */
  headerEncrypted: boolean;
  path: string;
  sizeBytes: number | null;
}

/** Proof for the gallery "DB check" panel that the file on disk is encrypted. */
export async function checkEncryption(sqlite: SQLiteDatabase): Promise<EncryptionCheck> {
  sqlite.execSync('PRAGMA wal_checkpoint(TRUNCATE);');
  const cipher = sqlite.getFirstSync<{ cipher_version: string }>('PRAGMA cipher_version;');
  const file = new File(toFileUri(sqlite.databasePath));
  const handle = file.open();
  let header: Uint8Array;
  try {
    header = await handle.readBytes(16);
  } finally {
    handle.close();
  }
  return {
    cipherVersion: cipher?.cipher_version ?? null,
    headerEncrypted: !isPlainSqliteHeader(header),
    path: sqlite.databasePath,
    sizeBytes: file.size,
  };
}

/**
 * "Erase all data and start fresh" (0H). Closes and deletes the database file and, for the
 * encrypted database, its key. The next openDb() starts a brand-new empty vault.
 */
export async function eraseDatabase(opened: OpenedDb): Promise<void> {
  opened.sqlite.closeSync();
  deleteDatabaseSync(opened.mode === 'encrypted' ? DB_NAME : DEV_DB_NAME);
  if (opened.mode === 'encrypted') await SecureStore.deleteItemAsync(KEY_ITEM, SECURE_OPTS);
}
