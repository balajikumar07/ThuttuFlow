/**
 * Which database the app opens.
 * - `encrypted`: the real app (APK). SQLCipher is required; if it is missing the app stops
 *   with an error and never falls back to a plain file.
 * - `dev-plain`: only inside Expo Go, which cannot load SQLCipher. Uses a separate file with
 *   fake test data, so the real encrypted file is never touched.
 */
export type DbMode = 'encrypted' | 'dev-plain';

export const DB_NAME = 'thuttuflow.db';
export const DEV_DB_NAME = 'thuttuflow-dev.db';

/** `executionEnvironment` comes from expo-constants: 'storeClient' means Expo Go. */
export function dbModeFor(executionEnvironment: string | undefined): DbMode {
  return executionEnvironment === 'storeClient' ? 'dev-plain' : 'encrypted';
}

export function dbNameFor(mode: DbMode): string {
  return mode === 'dev-plain' ? DEV_DB_NAME : DB_NAME;
}
