import { and, eq, isNull } from 'drizzle-orm';

import type { AppDb } from './client';
import { accounts, categories, settings } from './schema';
import { CASH_ACCOUNT_NAME, SEED_CATEGORIES } from './seedData';
import { DEFAULT_SETTINGS, encodeSetting, type SettingKey } from './settingsKeys';

/**
 * Idempotent first-install seed. Safe to run on every start:
 * - default settings are inserted only if missing (never overwrite user choices),
 * - categories only when the table is empty,
 * - the Cash account only if there is no cash account.
 */
export function seedIfNeeded(db: AppDb, now = Date.now()): void {
  db.transaction((tx) => {
    for (const key of Object.keys(DEFAULT_SETTINGS) as SettingKey[]) {
      tx.insert(settings)
        .values({ key, value: encodeSetting(key, DEFAULT_SETTINGS[key]) })
        .onConflictDoNothing()
        .run();
    }

    const anyCategory = tx.select({ id: categories.id }).from(categories).limit(1).all();
    if (anyCategory.length === 0) {
      SEED_CATEGORIES.forEach((c, i) => {
        tx.insert(categories)
          .values({
            kind: c.kind,
            name: c.name,
            icon: c.icon,
            colorSlot: c.colorSlot,
            sort: i,
            isDefault: true,
            systemCode: c.systemCode ?? null,
          })
          .run();
      });
    }

    const cash = tx
      .select({ id: accounts.id })
      .from(accounts)
      .where(and(eq(accounts.type, 'cash'), isNull(accounts.archivedAt)))
      .limit(1)
      .all();
    if (cash.length === 0) {
      tx.insert(accounts)
        .values({ type: 'cash', nickname: CASH_ACCOUNT_NAME, smsTracking: false, createdAt: now })
        .run();
    }
  });
}
