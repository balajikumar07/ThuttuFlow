/**
 * Bridge to the local native module `modules/thuttu-sms` (Phase 9b).
 * It is in the installed app only. In Expo Go and in tests it is missing, so `smsNative`
 * is null and the app stays in manual mode.
 */
import { requireOptionalNativeModule } from 'expo';

export interface RawSms {
  sender: string;
  /** Lives in memory only, for parsing. Never stored. */
  body: string;
  receivedAt: number;
}

/** A new bank SMS arrived. No text: the app reads it from the inbox. */
export interface SmsSignal {
  sender: string;
  receivedAt: number;
}

export interface UpiPing {
  /** Android package of the UPI app, e.g. com.phonepe.app. */
  pkg: string;
  at: number;
}

export interface Subscription {
  remove(): void;
}

export interface SmsNative {
  hasPermission(): boolean;
  /** Sets which sender headers the live listener signals. */
  setHeaders(headers: string[]): void;
  /** Inbox SMS from matching senders newer than `since` (epoch ms), oldest first. */
  readInbox(since: number, headers: string[], limit: number): Promise<RawSms[]>;
  upiAccessGranted(): boolean;
  openUpiAccessSettings(): void;
  recentUpiPings(since: number): UpiPing[];
  clearUpiPings(): void;
  addListener(event: 'onSms', listener: (signal: SmsSignal) => void): Subscription;
}

export const smsNative: SmsNative | null = requireOptionalNativeModule<SmsNative>('ThuttuSms');

/**
 * UPI tagging switched on or off. On: Android's "Notification access" page opens if access
 * isn't given yet. Off: the kept app/time list is cleared.
 */
export function applyUpiTagging(on: boolean, native: SmsNative | null = smsNative): void {
  if (!native) return;
  if (on && !native.upiAccessGranted()) native.openUpiAccessSettings();
  if (!on) native.clearUpiPings();
}
