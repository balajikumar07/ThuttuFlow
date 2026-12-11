/**
 * Phase 9b: real SMS → 9a pipeline. The native module is faked; the DB is the real schema.
 */
import { act, renderHook } from '@testing-library/react-native';
import { drizzle } from 'drizzle-orm/expo-sqlite';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';

import type { AppDb } from '@/db/client';
import migrations from '@/db/migrations/migrations';
import { loadRows } from '@/db/queries/ledger';
import { getSettings, setSetting } from '@/db/queries/settings';
import * as schema from '@/db/schema';
import { seedIfNeeded } from '@/db/seed';
import { istStartOfDay } from '@/domain/dates';
import { applyUpiTagging, type RawSms, type SmsNative, type SmsSignal, type UpiPing } from '@/platform/smsNative';
import { ALL_HEADERS } from '@/sms/banks';
import {
  CATCHUP_LIMIT,
  CATCHUP_OVERLAP_MS,
  catchUp,
  catchUpSince,
  changed,
  LIVE_RETRY_MS,
  senderHeaders,
  upiAppFor,
  UPI_WINDOW_MS,
} from '@/sms/sync';
import { useSmsSync } from '@/sms/useSmsSync';
import { useDataStore } from '@/state/dataStore';

import { createTestSqlite } from './helpers/nodeExpoSqlite';

const H = 3_600_000;
const IST = (y: number, m: number, d: number, h = 0) => istStartOfDay(y, m, d) + h * H;
const ACTIVATION = IST(2026, 12, 1);
const GPAY = 'com.google.android.apps.nbu.paisa.user';
const SENT = (rs: number, ref: string) =>
  `Sent Rs.${rs}.00 From HDFC Bank A/C *4821 To SWIGGY On 19/12/26 Ref ${ref} Not You? SMS BLOCK UPI to 7308080808`;

interface Fake extends SmsNative {
  inbox: RawSms[];
  pings: UpiPing[];
  granted: boolean;
  upiGranted: boolean;
  calls: { since: number; headers: string[]; limit: number }[];
  emit: (s: SmsSignal) => void;
  opened: number;
  cleared: number;
  listeners: number;
}

function fakeNative(): Fake {
  let listener: ((s: SmsSignal) => void) | null = null;
  const f: Fake = {
    inbox: [],
    pings: [],
    granted: true,
    upiGranted: false,
    calls: [],
    opened: 0,
    cleared: 0,
    listeners: 0,
    emit: (s) => listener?.(s),
    hasPermission: () => f.granted,
    setHeaders: () => undefined,
    readInbox: (since, headers, limit) => {
      f.calls.push({ since, headers, limit });
      return Promise.resolve(f.inbox.filter((m) => m.receivedAt > since).sort((a, b) => a.receivedAt - b.receivedAt));
    },
    upiAccessGranted: () => f.upiGranted,
    openUpiAccessSettings: () => void f.opened++,
    recentUpiPings: (since) => f.pings.filter((p) => p.at >= since),
    clearUpiPings: () => void f.cleared++,
    addListener: (_e, fn) => {
      listener = fn;
      f.listeners++;
      return {
        remove: () => {
          listener = null;
          f.listeners--;
        },
      };
    },
  };
  return f;
}

let db: AppDb;
let native: Fake;

beforeEach(async () => {
  const { client } = createTestSqlite();
  db = drizzle(client as never, { schema }) as unknown as AppDb;
  await migrate(db, migrations);
  seedIfNeeded(db, 1);
  setSetting(db, 'activation_ts', ACTIVATION);
  setSetting(db, 'sms_checkpoint_ts', ACTIVATION);
  setSetting(db, 'sms_enabled', true);
  db.insert(schema.accounts).values({ type: 'bank', nickname: 'HDFC', last4: '4821', smsKeyword: 'mybank', createdAt: 1 }).run();
  native = fakeNative();
});

const rows = () => loadRows(db, { start: 0, end: IST(2027, 1, 1) });

describe('pure helpers', () => {
  it('reads from the checkpoint less the overlap, never before activation or the last resume', () => {
    expect(catchUpSince(1_000_000, null)).toBe(1_000_000);
    expect(catchUpSince(1_000_000, 1_000_000)).toBe(1_000_000);
    expect(catchUpSince(1_000_000, 9_000_000)).toBe(9_000_000 - CATCHUP_OVERLAP_MS);
    // Resumed at 8_900_000: the paused time before it is never read, even with the overlap.
    expect(catchUpSince(1_000_000, 9_000_000, 8_900_000)).toBe(8_900_000);
  });

  it('tags the nearest known UPI app within ±3 minutes only', () => {
    const at = 10_000_000;
    expect(upiAppFor(at, [])).toBeNull();
    expect(upiAppFor(at, [{ pkg: GPAY, at: at + UPI_WINDOW_MS + 1 }])).toBeNull();
    expect(upiAppFor(at, [{ pkg: 'com.example.chat', at }])).toBeNull();
    expect(
      upiAppFor(at, [
        { pkg: GPAY, at: at - 120_000 },
        { pkg: 'com.phonepe.app', at: at + 30_000 },
      ]),
    ).toBe('PhonePe');
  });

  it('filters senders by every bank header plus the accounts’ own keywords', () => {
    const h = senderHeaders(db);
    expect(h).toEqual(expect.arrayContaining([...ALL_HEADERS, 'MYBANK']));
    expect(new Set(h).size).toBe(h.length);
  });

  it('counts a change only when a row was saved or linked', () => {
    expect(changed(null)).toBe(false);
    expect(changed({ saved: 0, linked: 0, duplicate: 3, skipped: 2 })).toBe(false);
    expect(changed({ saved: 0, linked: 1, duplicate: 0, skipped: 0 })).toBe(true);
  });
});

describe('catch-up', () => {
  it('does nothing without the module, with tracking off, before activation or without permission', async () => {
    native.inbox = [{ sender: 'AD-HDFCBK', body: SENT(250, '634512987654'), receivedAt: IST(2026, 12, 19, 12) }];
    expect(await catchUp(db, null, 1)).toBeNull();
    setSetting(db, 'sms_enabled', false);
    expect(await catchUp(db, native, 1)).toBeNull();
    setSetting(db, 'sms_enabled', true);
    native.granted = false;
    expect(await catchUp(db, native, 1)).toBeNull();
    native.granted = true;
    setSetting(db, 'activation_ts', null);
    expect(await catchUp(db, native, 1)).toBeNull();
    expect(native.calls).toHaveLength(0);
    expect(rows()).toHaveLength(0);
  });

  it('saves new bank SMS once, moves the checkpoint and re-reads safely', async () => {
    const at = IST(2026, 12, 19, 12);
    native.inbox = [
      { sender: 'AD-HDFCBK', body: SENT(250, '634512987654'), receivedAt: at },
      { sender: 'VM-HDFCBK', body: 'Your OTP is 482913. Do not share.', receivedAt: at + 1000 },
    ];
    const a = await catchUp(db, native, 1);
    expect(a).toEqual({ saved: 1, linked: 0, duplicate: 0, skipped: 1 });
    expect(native.calls[0]).toMatchObject({ since: ACTIVATION, limit: CATCHUP_LIMIT });
    expect(native.calls[0]!.headers).toContain('HDFCBK');
    expect(getSettings(db).sms_checkpoint_ts).toBe(at + 1000);
    // Second pass reads from the checkpoint less the overlap: the same SMS is not saved twice.
    const b = await catchUp(db, native, 2);
    expect(native.calls[1]!.since).toBe(at + 1000 - CATCHUP_OVERLAP_MS);
    expect(b).toEqual({ saved: 0, linked: 0, duplicate: 1, skipped: 1 });
    expect(rows()).toHaveLength(1);
  });

  it('never reads SMS from before activation or from the paused time', async () => {
    const resumed = IST(2026, 12, 10);
    setSetting(db, 'sms_checkpoint_ts', resumed);
    setSetting(db, 'sms_floor_ts', resumed);
    native.readInbox = (since) => {
      native.calls.push({ since, headers: [], limit: 0 });
      // A misbehaving reader returning older SMS anyway.
      return Promise.resolve([
        { sender: 'AD-HDFCBK', body: SENT(100, '634500000001'), receivedAt: ACTIVATION - H },
        { sender: 'AD-HDFCBK', body: SENT(200, '634500000002'), receivedAt: resumed - 60_000 },
        { sender: 'AD-HDFCBK', body: SENT(300, '634500000003'), receivedAt: resumed + H },
      ]);
    };
    await catchUp(db, native, 1);
    expect(native.calls[0]!.since).toBe(resumed);
    expect(rows().map((r) => r.amount)).toEqual([30_000]);
  });

  it('tags UPI payments with the UPI app only when tagging is on and access is given', async () => {
    const at = IST(2026, 12, 19, 12);
    native.inbox = [{ sender: 'AD-HDFCBK', body: SENT(250, '634512987654'), receivedAt: at }];
    native.pings = [{ pkg: GPAY, at: at - 20_000 }];
    native.upiGranted = true;
    setSetting(db, 'upi_tagging', true);
    await catchUp(db, native, 1);
    expect(rows()[0]).toMatchObject({ mode: 'UPI', upiApp: 'GPay' });
  });

  it('leaves UPI app empty when tagging is off', async () => {
    const at = IST(2026, 12, 19, 12);
    native.inbox = [{ sender: 'AD-HDFCBK', body: SENT(250, '634512987654'), receivedAt: at }];
    native.pings = [{ pkg: GPAY, at }];
    native.upiGranted = true;
    await catchUp(db, native, 1);
    expect(rows()[0]!.upiApp).toBeNull();
  });
});

describe('UPI tagging switch', () => {
  it('opens Android’s notification access page only when needed, and clears on off', () => {
    applyUpiTagging(true, native);
    expect(native.opened).toBe(1);
    native.upiGranted = true;
    applyUpiTagging(true, native);
    expect(native.opened).toBe(1);
    applyUpiTagging(false, native);
    expect(native.cleared).toBe(1);
    expect(() => applyUpiTagging(true, null)).not.toThrow();
  });
});

describe('useSmsSync', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const flush = () => act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });

  it('catches up on mount and after a live signal, and refreshes screens', async () => {
    const at = IST(2026, 12, 19, 12);
    native.inbox = [{ sender: 'AD-HDFCBK', body: SENT(250, '634512987654'), receivedAt: at }];
    const v0 = useDataStore.getState().version;
    const { unmount } = await renderHook(() => useSmsSync(db, native));
    await flush();
    expect(native.calls).toHaveLength(1);
    expect(rows()).toHaveLength(1);
    expect(useDataStore.getState().version).toBe(v0 + 1);

    // A new SMS arrives: the signal has no text; the inbox is read a few seconds later.
    native.inbox.push({ sender: 'AD-HDFCBK', body: SENT(90, '634512980000'), receivedAt: at + H });
    native.emit({ sender: 'AD-HDFCBK', receivedAt: at + H });
    expect(native.calls).toHaveLength(1);
    await act(async () => {
      jest.advanceTimersByTime(LIVE_RETRY_MS[0]);
    });
    await flush();
    expect(native.calls).toHaveLength(2);
    expect(rows()).toHaveLength(2);

    await unmount();
    expect(native.listeners).toBe(0);
  });

  it('does nothing without the native module', async () => {
    await renderHook(() => useSmsSync(db, null));
    await flush();
    expect(rows()).toHaveLength(0);
  });
});
