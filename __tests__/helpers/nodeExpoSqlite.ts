/// <reference types="node" />
/**
 * Test-only adapter: the small part of expo-sqlite's sync API that Drizzle's expo driver
 * uses (prepareSync → executeSync / executeForRawResultSync), backed by Node's built-in
 * SQLite. Lets the real migrate() and seedIfNeeded() run in Jest.
 */
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

type Params = SQLInputValue[];

export function createTestSqlite() {
  const native = new DatabaseSync(':memory:');
  native.exec('PRAGMA foreign_keys = ON');
  const client = {
    prepareSync(sqlText: string) {
      const stmt = native.prepare(sqlText);
      const returnsRows = stmt.columns().length > 0;
      return {
        executeSync(params: Params = []) {
          if (returnsRows) {
            const rows = stmt.all(...params);
            return {
              changes: 0,
              lastInsertRowId: 0,
              getAllSync: () => rows,
              getFirstSync: () => rows[0] ?? null,
            };
          }
          const r = stmt.run(...params);
          return {
            changes: Number(r.changes),
            lastInsertRowId: Number(r.lastInsertRowid),
            getAllSync: () => [],
            getFirstSync: () => null,
          };
        },
        executeForRawResultSync(params: Params = []) {
          stmt.setReturnArrays(true);
          const rows = returnsRows ? stmt.all(...params) : (stmt.run(...params), []);
          stmt.setReturnArrays(false);
          return { getAllSync: () => rows };
        },
        finalizeSync() {},
      };
    },
    execSync(sqlText: string) {
      native.exec(sqlText);
    },
  };
  return { native, client };
}
