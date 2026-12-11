/**
 * Runs the SMS reader while the app is open (Phase 9b): catch-up on open and on return,
 * and a catch-up shortly after each live "new bank SMS" signal. Screens refresh through
 * the data version. Does nothing in Expo Go or tests (no native module).
 */
import { useEffect } from 'react';
import { AppState } from 'react-native';

import type { AppDb } from '@/db/client';
import { nowMs } from '@/domain/dates';
import { smsNative, type SmsNative } from '@/platform/smsNative';
import { useDataStore } from '@/state/dataStore';

import { catchUp, changed, LIVE_RETRY_MS, senderHeaders } from './sync';

export function useSmsSync(db: AppDb, native: SmsNative | null = smsNative): void {
  useEffect(() => {
    if (!native) return;
    let alive = true;
    let running = false;
    let again = false;
    const timers = new Set<ReturnType<typeof setTimeout>>();

    const run = async () => {
      if (running) {
        again = true;
        return;
      }
      running = true;
      try {
        do {
          again = false;
          const sum = await catchUp(db, native, nowMs());
          if (alive && changed(sum)) useDataStore.getState().bump();
        } while (again && alive);
      } catch {
        // Permission taken away or the inbox unreadable: try again on the next resume.
      } finally {
        running = false;
      }
    };

    native.setHeaders(senderHeaders(db));
    void run();
    const app = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        native.setHeaders(senderHeaders(db));
        void run();
      }
    });
    const live = native.addListener('onSms', () => {
      for (const ms of LIVE_RETRY_MS) {
        const id = setTimeout(() => {
          timers.delete(id);
          void run();
        }, ms);
        timers.add(id);
      }
    });
    return () => {
      alive = false;
      app.remove();
      live.remove();
      timers.forEach(clearTimeout);
    };
  }, [db, native]);
}
