/**
 * Android's own fingerprint / screen-lock prompts (expo-local-authentication).
 * Nothing leaves the phone: the OS answers yes or no.
 */
import * as LocalAuthentication from 'expo-local-authentication';

/** Fingerprint or face is set up on this phone. */
export async function biometricReady(): Promise<boolean> {
  try {
    const [hw, enrolled] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
    ]);
    return hw && enrolled;
  } catch {
    return false;
  }
}

/** The phone has any screen lock (PIN, pattern, password) or biometrics. */
export async function deviceSecure(): Promise<boolean> {
  try {
    const level = await LocalAuthentication.getEnrolledLevelAsync();
    return level !== LocalAuthentication.SecurityLevel.NONE;
  } catch {
    return false;
  }
}

/** Biometrics only (unlocking Thuttu). The Thuttu PIN is the fallback, not the phone PIN. */
export async function askBiometric(promptMessage: string, cancelLabel: string): Promise<boolean> {
  try {
    const r = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel,
      disableDeviceFallback: true,
    });
    return r.success;
  } catch {
    return false;
  }
}

/** Biometrics or the phone's own screen lock (Forgot PIN, 0E). */
export async function askDevice(promptMessage: string): Promise<boolean> {
  try {
    const r = await LocalAuthentication.authenticateAsync({
      promptMessage,
      disableDeviceFallback: false,
    });
    return r.success;
  } catch {
    return false;
  }
}
