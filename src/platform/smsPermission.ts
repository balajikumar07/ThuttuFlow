/**
 * SMS permission for 1D (and Settings later).
 * - Expo Go can never hold READ_SMS (not in its manifest), and asking can hang forever there,
 *   so we don't ask: the answer is 'unavailable' and the app goes manual.
 * - In the APK the system dialog is shown, with a safety timeout so the button never spins
 *   for ever if Android doesn't answer.
 */
import { isRunningInExpoGo } from 'expo';
import { PermissionsAndroid, Platform } from 'react-native';

export type SmsPermission = 'granted' | 'denied' | 'unavailable';

/** Long enough to read the dialog; it only fires if Android never answers. */
export const SMS_REQUEST_TIMEOUT_MS = 60_000;

/** Resolves with `fallback` if `p` hasn't settled after `ms` (or if it rejects). */
export function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise<T>((resolve) => {
    const id = setTimeout(() => resolve(fallback), ms);
    p.then(
      (v) => {
        clearTimeout(id);
        resolve(v);
      },
      () => {
        clearTimeout(id);
        resolve(fallback);
      },
    );
  });
}

export async function requestSmsPermission(
  deps: { inExpoGo?: boolean; os?: string; timeoutMs?: number } = {},
): Promise<SmsPermission> {
  const os = deps.os ?? Platform.OS;
  const inExpoGo = deps.inExpoGo ?? isRunningInExpoGo();
  if (os !== 'android' || inExpoGo) return 'unavailable';
  const ask = PermissionsAndroid.requestMultiple([
    PermissionsAndroid.PERMISSIONS.READ_SMS,
    PermissionsAndroid.PERMISSIONS.RECEIVE_SMS,
  ]).then((r) =>
    r[PermissionsAndroid.PERMISSIONS.READ_SMS] === PermissionsAndroid.RESULTS.GRANTED &&
    r[PermissionsAndroid.PERMISSIONS.RECEIVE_SMS] === PermissionsAndroid.RESULTS.GRANTED
      ? ('granted' as const)
      : ('denied' as const),
  );
  return withTimeout(ask, deps.timeoutMs ?? SMS_REQUEST_TIMEOUT_MS, 'denied');
}
