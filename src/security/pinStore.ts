/**
 * The PIN record in SecureStore (Android Keystore), on this device only.
 */
import { getRandomBytes } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

import { calibrateRounds, hashPin, parsePinRecord, verifyPin, type PinDeps } from './pinHash';

const PIN_ITEM = 'tf.pin.v1';
const OPTS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};
const deps: PinDeps = { randomBytes: getRandomBytes, now: () => Date.now() };

export async function savePin(pin: string): Promise<void> {
  const rounds = calibrateRounds(deps);
  const rec = await hashPin(pin, rounds, deps);
  await SecureStore.setItemAsync(PIN_ITEM, JSON.stringify(rec), OPTS);
}

export async function hasPin(): Promise<boolean> {
  return parsePinRecord(await SecureStore.getItemAsync(PIN_ITEM, OPTS)) !== null;
}

export async function checkPin(pin: string): Promise<boolean> {
  const rec = parsePinRecord(await SecureStore.getItemAsync(PIN_ITEM, OPTS));
  return rec ? verifyPin(pin, rec) : false;
}

export async function deletePin(): Promise<void> {
  await SecureStore.deleteItemAsync(PIN_ITEM, OPTS);
}
