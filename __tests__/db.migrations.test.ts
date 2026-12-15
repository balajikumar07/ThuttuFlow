/// <reference types="node" />
/**
 * Runs the real migration SQL on Node's built-in SQLite to prove the constraints
 * and the append-only roles triggers work. (The device uses SQLCipher, same SQL.)
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { DatabaseSync } from 'node:sqlite';

import journal from '../src/db/migrations/meta/_journal.json';

function migratedDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const entry of journal.entries) {
    const sqlText = readFileSync(
      join(__dirname, '../src/db/migrations', `${entry.tag}.sql`),
      'utf8',
    );
    for (const stmt of sqlText.split('--> statement-breakpoint')) {
      if (stmt.trim()) db.exec(stmt);
    }
  }
  return db;
}

const insertRole = (db: DatabaseSync, start: string) =>
  db
    .prepare(
      `INSERT INTO roles (company, title, start_month, monthly_salary, created_at) VALUES ('Acme', 'Dev', ?, 5000000, 1)`,
    )
    .run(start);

describe('migrations', () => {
  it('applies every migration in the journal', () => {
    const db = migratedDb();
    const tables = db
      .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`)
      .all()
      .map((r) => (r as { name: string }).name)
      .sort();
    expect(tables).toEqual(
      [
        'accounts',
        'borrow_payments',
        'borrowings',
        'budgets',
        'categories',
        'ignored_senders',
        'merchant_rules',
        'pending_sms',
        'roles',
        'settings',
        'transactions',
      ].sort(),
    );
  });

  it('0002 upgrades an existing phone: accounts rebuilt inside one transaction, links kept', () => {
    // As drizzle runs it on the phone: foreign keys on, each migration inside BEGIN … COMMIT.
    const db = new DatabaseSync(':memory:');
    db.exec('PRAGMA foreign_keys = ON');
    const run = (tag: string) => {
      const text = readFileSync(join(__dirname, '../src/db/migrations', `${tag}.sql`), 'utf8');
      db.exec('BEGIN');
      for (const stmt of text.split('--> statement-breakpoint')) if (stmt.trim()) db.exec(stmt);
      db.exec('COMMIT');
    };
    run('0000_init');
    run('0001_roles_append_only');
    db.exec(`INSERT INTO accounts (id, type, nickname, last4, created_at) VALUES (7, 'bank', 'CUB', '4821', 1)`);
    db.exec(
      `INSERT INTO transactions (kind, amount, occurred_at, account_id, source, created_at, updated_at) VALUES ('expense', 100, 1, 7, 'sms', 1, 1)`,
    );
    run('0002_accounts_last3');
    expect(db.prepare('SELECT id, nickname, last4 FROM accounts').all()).toEqual([{ id: 7, nickname: 'CUB', last4: '4821' }]);
    expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    expect(db.prepare('SELECT account_id FROM transactions').get()).toEqual({ account_id: 7 });
    // The new rule works, the old ones still hold, and the links are still enforced.
    db.exec(`INSERT INTO accounts (type, nickname, last4, created_at) VALUES ('bank', 'ICICI', 'X123', 1)`);
    expect(() => db.exec(`INSERT INTO accounts (type, nickname, last4, created_at) VALUES ('bank', 'B', '123', 1)`)).toThrow(/CHECK/);
    expect(() =>
      db.exec(`INSERT INTO transactions (kind, amount, occurred_at, account_id, source, created_at, updated_at) VALUES ('expense', 1, 1, 999, 'sms', 1, 1)`),
    ).toThrow(/FOREIGN KEY/);
  });

  describe('accounts', () => {
    const add = (db: DatabaseSync, type: string, last4: string | null) =>
      db
        .prepare(`INSERT INTO accounts (type, nickname, last4, created_at) VALUES (?, 'X', ?, 1)`)
        .run(type, last4);

    it('accepts exactly 4 digits for bank/card and null for cash', () => {
      const db = migratedDb();
      expect(() => add(db, 'bank', '4821')).not.toThrow();
      expect(() => add(db, 'card', '0901')).not.toThrow();
      expect(() => add(db, 'cash', null)).not.toThrow();
    });

    it('accepts X + 3 digits for banks whose SMS show only 3 (ICICI)', () => {
      const db = migratedDb();
      expect(() => add(db, 'bank', 'X123')).not.toThrow();
      expect(() => add(db, 'card', 'X901')).not.toThrow();
    });

    it.each([['12345'], ['123'], ['12a4'], ['50100012344821'], ['XX12'], ['X12'], ['x123'], ['X1234']])(
      'rejects last4 = %s (never store full numbers)',
      (v) => {
        expect(() => add(migratedDb(), 'bank', v)).toThrow(/CHECK/);
      },
    );

    it('rejects a bank account without last4 and cash with last4', () => {
      const db = migratedDb();
      expect(() => add(db, 'bank', null)).toThrow(/CHECK/);
      expect(() => add(db, 'cash', '1234')).toThrow(/CHECK/);
    });

    it('rejects statement/due days outside 1–31', () => {
      const db = migratedDb();
      const sql = `INSERT INTO accounts (type, nickname, last4, statement_day, due_day, created_at) VALUES ('card','C','1111',?,?,1)`;
      expect(() => db.prepare(sql).run(32, 5)).toThrow(/CHECK/);
      expect(() => db.prepare(sql).run(15, 0)).toThrow(/CHECK/);
      expect(() => db.prepare(sql).run(31, 31)).not.toThrow();
    });
  });

  describe('transactions', () => {
    const add = (db: DatabaseSync, amount: number, dedupe: string | null = null) =>
      db
        .prepare(
          `INSERT INTO transactions (kind, amount, occurred_at, source, dedupe_key, created_at, updated_at) VALUES ('expense', ?, 1, 'manual', ?, 1, 1)`,
        )
        .run(amount, dedupe);

    it('requires amount > 0 (paise, never signed)', () => {
      const db = migratedDb();
      expect(() => add(db, 34950)).not.toThrow();
      expect(() => add(db, 0)).toThrow(/CHECK/);
      expect(() => add(db, -100)).toThrow(/CHECK/);
    });

    it('keeps dedupe_key unique but allows many nulls', () => {
      const db = migratedDb();
      add(db, 100, 'UTR1');
      expect(() => add(db, 100, 'UTR1')).toThrow(/UNIQUE/);
      expect(() => {
        add(db, 100);
        add(db, 100);
      }).not.toThrow();
    });

    it('rejects an unknown kind or subtype', () => {
      const db = migratedDb();
      expect(() =>
        db
          .prepare(
            `INSERT INTO transactions (kind, amount, occurred_at, source, created_at, updated_at) VALUES ('gift', 1, 1, 'manual', 1, 1)`,
          )
          .run(),
      ).toThrow(/CHECK/);
      expect(() =>
        db
          .prepare(
            `INSERT INTO transactions (kind, subtype, amount, occurred_at, source, created_at, updated_at) VALUES ('transfer', 'loan', 1, 1, 'manual', 1, 1)`,
          )
          .run(),
      ).toThrow(/CHECK/);
    });
  });

  describe('roles are append-only', () => {
    it('never allows deleting a role', () => {
      const db = migratedDb();
      insertRole(db, '2024-01');
      expect(() => db.exec('DELETE FROM roles')).toThrow(/append-only/);
    });

    it('allows closing the current role, then makes it read-only', () => {
      const db = migratedDb();
      insertRole(db, '2024-01');
      db.exec(`UPDATE roles SET end_month = '2025-06' WHERE id = 1`);
      expect(() => db.exec(`UPDATE roles SET note = 'edited' WHERE id = 1`)).toThrow(/read-only/);
      expect(() => db.exec(`UPDATE roles SET end_month = '2025-07' WHERE id = 1`)).toThrow(
        /read-only/,
      );
    });

    it('does not allow editing the current role other than closing it', () => {
      const db = migratedDb();
      insertRole(db, '2024-01');
      expect(() => db.exec(`UPDATE roles SET monthly_salary = 1 WHERE id = 1`)).toThrow(
        /only be closed/,
      );
      expect(() => db.exec(`UPDATE roles SET end_month = '2023-12' WHERE id = 1`)).toThrow(
        /only be closed/,
      );
    });

    it('rejects a badly formatted month', () => {
      expect(() => insertRole(migratedDb(), '2024-1')).toThrow(/CHECK/);
    });
  });
});
