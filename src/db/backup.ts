/**
 * Backup dump and restore (Screen 8F / 8G). The file format lives in domain/backup.ts.
 * - Everything the user made is included. Device-only state is not: the PIN (SecureStore),
 *   the database key, lockout counters, the picked download folder, onboarding drafts,
 *   biometric choice, and the unused SMS ingest queue (pending_sms; 9b reads the inbox instead).
 * - Restore replaces every table in ONE transaction: any bad row rolls the whole thing back,
 *   so the phone never ends up half-restored. The career timeline's append-only triggers are
 *   dropped only inside that transaction and re-created from the same migration SQL.
 */
import { getTableColumns, isNull, sql } from 'drizzle-orm';
import type { SQLiteTable } from 'drizzle-orm/sqlite-core';

import { BackupError, type BackupPayload } from '@/domain/backup';

import type { AppDb } from './client';
import migrations from './migrations/migrations';
import rolesTriggersSql from './migrations/0001_roles_append_only.sql';
import {
  accounts,
  borrowings,
  borrowPayments,
  budgets,
  categories,
  ignoredSenders,
  merchantRules,
  pendingSms,
  roles,
  settings,
  transactions,
} from './schema';
import { DEFAULT_SETTINGS, type SettingKey } from './settingsKeys';

/** Insert order (parents first). Delete runs in reverse. */
const TABLES: [string, SQLiteTable][] = [
  ['accounts', accounts],
  ['categories', categories],
  ['transactions', transactions],
  ['merchant_rules', merchantRules],
  ['ignored_senders', ignoredSenders],
  ['budgets', budgets],
  ['borrowings', borrowings],
  ['borrow_payments', borrowPayments],
  ['roles', roles],
];

/** Settings that belong to this phone, never copied in or out. */
export const DEVICE_SETTINGS: readonly SettingKey[] = [
  'lock_fails',
  'lock_level',
  'lock_until',
  'export_dir_uri',
  'onboarding_step',
  'onboarding_draft',
  'backup_snooze_until',
  'biometric_enabled',
  'last_backup_ts',
  'last_backup_size',
];

/** Number of migrations this app knows: written into backups as their schema version. */
export const SCHEMA_VERSION: number = migrations.journal.entries.length;

export function dumpAll(db: AppDb): BackupPayload {
  const tables: BackupPayload['tables'] = {};
  for (const [name, table] of TABLES) {
    tables[name] = db.select().from(table).all() as Record<string, unknown>[];
  }
  const out: Record<string, string> = {};
  for (const r of db.select().from(settings).all()) {
    if (r.key in DEFAULT_SETTINGS && !DEVICE_SETTINGS.includes(r.key as SettingKey)) out[r.key] = r.value;
  }
  return { tables, settings: out };
}

export interface BackupCounts {
  transactions: number;
  accounts: number;
  borrowings: number;
  roles: number;
}

export function backupCounts(db: AppDb): BackupCounts {
  const n = (q: { n: number } | undefined) => Number(q?.n ?? 0);
  const count = sql<number>`count(*)`;
  return {
    transactions: n(db.select({ n: count }).from(transactions).where(isNull(transactions.deletedAt)).get()),
    accounts: n(db.select({ n: count }).from(accounts).where(isNull(accounts.archivedAt)).get()),
    borrowings: n(db.select({ n: count }).from(borrowings).get()),
    roles: n(db.select({ n: count }).from(roles).get()),
  };
}

const ROLE_TRIGGERS = ['roles_no_delete', 'roles_archived_read_only', 'roles_current_close_only'];

function cleanRow(table: SQLiteTable, raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new BackupError('damaged');
  const cols = getTableColumns(table);
  const row: Record<string, unknown> = {};
  for (const key of Object.keys(cols)) {
    if (!(key in raw)) continue;
    const v = (raw as Record<string, unknown>)[key];
    if (v !== null && !['string', 'number', 'boolean'].includes(typeof v)) {
      throw new BackupError('damaged');
    }
    row[key] = v;
  }
  return row;
}

/**
 * Replaces all data with the backup's. Throws BackupError('damaged') (and changes nothing)
 * if any row breaks a rule.
 */
export function restoreAll(db: AppDb, payload: BackupPayload): void {
  const keep = db
    .select()
    .from(settings)
    .all()
    .filter((r) => DEVICE_SETTINGS.includes(r.key as SettingKey));
  try {
    db.transaction((tx) => {
      for (const t of ROLE_TRIGGERS) tx.run(sql.raw(`DROP TRIGGER IF EXISTS \`${t}\``));
      tx.delete(pendingSms).run();
      for (const [, table] of [...TABLES].reverse()) tx.delete(table).run();
      tx.delete(settings).run();

      for (const [name, table] of TABLES) {
        const rows = payload.tables[name] ?? [];
        if (!Array.isArray(rows)) throw new BackupError('damaged');
        for (const raw of rows) tx.insert(table).values(cleanRow(table, raw)).run();
      }
      for (const [key, value] of Object.entries(payload.settings)) {
        if (!(key in DEFAULT_SETTINGS) || DEVICE_SETTINGS.includes(key as SettingKey)) continue;
        if (typeof value !== 'string') throw new BackupError('damaged');
        tx.insert(settings).values({ key, value }).run();
      }
      for (const r of keep) tx.insert(settings).values(r).onConflictDoNothing().run();
      tx.insert(settings)
        .values({ key: 'onboarded', value: 'true' })
        .onConflictDoUpdate({ target: settings.key, set: { value: 'true' } })
        .run();

      for (const stmt of rolesTriggersSql.split('--> statement-breakpoint')) {
        if (stmt.trim()) tx.run(sql.raw(stmt));
      }
    });
  } catch (e) {
    if (e instanceof BackupError) throw e;
    throw new BackupError('damaged');
  }
}
