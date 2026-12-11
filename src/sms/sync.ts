/**
 * Phase 9b: feeds real SMS from the phone into the 9a pipeline (parse → classify → ingest).
 * - Catch-up: on app open and on return to the app, read the inbox from the last checkpoint.
 *   Never earlier than the activation time (hard rule: older SMS are ignored).
 * - Live: a new bank SMS while the app is open triggers a catch-up a few seconds later (the
 *   SMS app needs a moment to write it to the inbox). One source, so one time per SMS.
 * - UPI tagging (optional): a UPI payment SMS is tagged with the UPI app that posted a
 *   notification within ±3 minutes. Only the app and time are known, never the text.
 * - SMS text is held in memory for parsing only. It is never written anywhere.
 */
import type { AppDb } from '@/db/client';
import { ingestBatch, type BatchSummary } from '@/db/queries/sms';
import { getSettings } from '@/db/queries/settings';
import { accounts } from '@/db/schema';
import type { RawSms, SmsNative, UpiPing } from '@/platform/smsNative';

import { ALL_HEADERS } from './banks';
import type { SmsInput } from './classify';

/** Re-read a little before the checkpoint in case an SMS landed with an older inbox time. */
export const CATCHUP_OVERLAP_MS = 5 * 60_000;
/** Most SMS read in one catch-up; the rest follow on the next one. */
export const CATCHUP_LIMIT = 500;
export const UPI_WINDOW_MS = 3 * 60_000;

export const UPI_APPS: Record<string, string> = {
  'com.google.android.apps.nbu.paisa.user': 'GPay',
  'com.phonepe.app': 'PhonePe',
  'net.one97.paytm': 'Paytm',
  'in.org.npci.upiapp': 'BHIM',
  'com.dreamplug.androidapp': 'CRED',
  'in.amazon.mShop.android.shopping': 'Amazon Pay',
};

/** Known bank headers plus every account's own "SMS sender keyword". */
export function senderHeaders(db: AppDb): string[] {
  const own = db
    .select({ k: accounts.smsKeyword })
    .from(accounts)
    .all()
    .map((r) => (r.k ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, ''))
    .filter((k) => k.length >= 3);
  return [...new Set([...ALL_HEADERS, ...own])];
}

/** The UPI app whose notification is nearest to `at`, within the window. */
export function upiAppFor(at: number, pings: readonly UpiPing[]): string | null {
  let best: UpiPing | null = null;
  for (const p of pings) {
    const label = UPI_APPS[p.pkg];
    if (!label || Math.abs(p.at - at) > UPI_WINDOW_MS) continue;
    if (!best || Math.abs(p.at - at) < Math.abs(best.at - at)) best = p;
  }
  return best ? UPI_APPS[best.pkg]! : null;
}

/**
 * First time to read from: the checkpoint less the overlap, never before activation and never
 * before the last resume (SMS from a paused time are not read).
 */
export function catchUpSince(activationTs: number, checkpointTs: number | null, floorTs: number | null = null): number {
  return Math.max(activationTs, floorTs ?? 0, (checkpointTs ?? activationTs) - CATCHUP_OVERLAP_MS);
}

/** Tracking is on, started, and Android has given the permission. */
export function canRead(db: AppDb, native: SmsNative | null): native is SmsNative {
  const s = getSettings(db);
  return !!native && s.sms_enabled && s.activation_ts !== null && native.hasPermission();
}

function pingsFor(db: AppDb, native: SmsNative, since: number): UpiPing[] {
  if (!getSettings(db).upi_tagging || !native.upiAccessGranted()) return [];
  return native.recentUpiPings(since - UPI_WINDOW_MS);
}

function toInputs(msgs: readonly RawSms[], pings: readonly UpiPing[]): SmsInput[] {
  return msgs.map((m) => ({
    sender: m.sender,
    body: m.body,
    receivedAt: m.receivedAt,
    upiApp: upiAppFor(m.receivedAt, pings),
  }));
}

/** Reads the inbox since the checkpoint. null when tracking can't run. */
export async function catchUp(db: AppDb, native: SmsNative | null, now: number): Promise<BatchSummary | null> {
  if (!canRead(db, native)) return null;
  const s = getSettings(db);
  const since = catchUpSince(s.activation_ts!, s.sms_checkpoint_ts, s.sms_floor_ts);
  const msgs = await native.readInbox(since, senderHeaders(db), CATCHUP_LIMIT);
  // Tracking may have been paused while the inbox was read.
  if (!canRead(db, native)) return null;
  const fresh = msgs.filter((m) => m.receivedAt >= since);
  return ingestBatch(db, toInputs(fresh, pingsFor(db, native, since)), now);
}

/** After a live signal, catch up at these delays (the second one if the inbox was slow). */
export const LIVE_RETRY_MS = [3_000, 15_000] as const;

/** Something new to show (a row saved or linked). */
export function changed(sum: BatchSummary | null): boolean {
  return !!sum && sum.saved + sum.linked > 0;
}
