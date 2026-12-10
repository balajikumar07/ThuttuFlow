import { ne } from 'drizzle-orm';

import type { AppDb } from '../client';
import { accounts } from '../schema';
import { getSettings, setSetting } from './settings';
import type { ValidAccount } from '@/domain/accountDraft';

/**
 * Saves the 1C accounts. Going back to 1C and continuing again replaces them, so nothing is
 * duplicated. Only allowed before onboarding is finished, when the only non-cash accounts are
 * the ones from 1C and no transaction can point at them.
 */
export function saveOnboardingAccounts(db: AppDb, list: readonly ValidAccount[], now = Date.now()) {
  if (getSettings(db).onboarded) throw new Error('onboarding already finished');
  db.transaction((tx) => {
    tx.delete(accounts).where(ne(accounts.type, 'cash')).run();
    for (const a of list) {
      tx.insert(accounts)
        .values({
          type: a.type,
          nickname: a.nickname,
          last4: a.last4,
          creditLimit: a.type === 'card' ? a.creditLimit : null,
          statementDay: a.type === 'card' ? a.statementDay : null,
          createdAt: now,
        })
        .run();
    }
  });
}

/**
 * 1D: both buttons finish onboarding. Tracking starts now; older SMS are ignored.
 */
export function finishOnboarding(db: AppDb, opts: { smsEnabled: boolean }, now = Date.now()) {
  db.transaction(() => {
    setSetting(db, 'sms_enabled', opts.smsEnabled);
    setSetting(db, 'activation_ts', now);
    setSetting(db, 'sms_checkpoint_ts', now);
    setSetting(db, 'onboarding_draft', '');
    setSetting(db, 'onboarding_step', 1);
    setSetting(db, 'onboarded', true);
  });
}
