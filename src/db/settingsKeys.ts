/**
 * Typed settings (brief §4 "settings"). Stored as text in the key → value table.
 * Owner defaults from docs/DECISIONS.md: Ocean, System mode, auto-lock Immediately,
 * hide in recents / block screenshots ON.
 */
import type { ModeSetting, ThemeName } from '@/theme/tokens';

export interface Settings {
  theme: ThemeName;
  mode: ModeSetting;
  mask_default: boolean;
  /** Set once in onboarding 1D. null until then. */
  activation_ts: number | null;
  sms_enabled: boolean;
  upi_tagging: boolean;
  auto_lock: 'immediate' | '1m' | '5m';
  biometric_enabled: boolean;
  /** Block screenshots and hide the recents preview (DECISIONS: on by default). */
  block_screenshots: boolean;
  sms_checkpoint_ts: number | null;
  /** Last time tracking was resumed: SMS from before it (the paused time) are never read. */
  sms_floor_ts: number | null;
  last_backup_ts: number | null;
  onboarded: boolean;
  /** Onboarding page to resume at (1 = 1A … 4 = 1D) if the app is closed mid-way. */
  onboarding_step: number;
  /** 1C drafts (nicknames, last 4 digits, limits) as JSON, so they survive a restart. */
  onboarding_draft: string;
  /** App-lock PIN attempts (brief §5a). Survive a restart. */
  lock_fails: number;
  lock_level: number;
  lock_until: number | null;
  /** Profile (Screen 7): the user's name. Only on this phone. */
  profile_name: string;
  /** Size in bytes of the last backup file (Screen 8). */
  last_backup_size: number | null;
  /** Home backup reminder hidden until this time ("Remind me in 7 days" or ✕). */
  backup_snooze_until: number | null;
  /** Folder the user picked for downloads (Android Storage Access Framework URI). */
  export_dir_uri: string;
}

export type SettingKey = keyof Settings;

export const DEFAULT_SETTINGS: Settings = {
  theme: 'ocean',
  mode: 'system',
  mask_default: false,
  activation_ts: null,
  sms_enabled: false,
  upi_tagging: false,
  auto_lock: 'immediate',
  biometric_enabled: false,
  block_screenshots: true,
  sms_checkpoint_ts: null,
  sms_floor_ts: null,
  last_backup_ts: null,
  onboarded: false,
  onboarding_step: 1,
  onboarding_draft: '',
  lock_fails: 0,
  lock_level: 0,
  lock_until: null,
  profile_name: '',
  last_backup_size: null,
  backup_snooze_until: null,
  export_dir_uri: '',
};

export const ONBOARDING_STEPS = 4;

const ENUMS: Partial<Record<SettingKey, readonly string[]>> = {
  theme: ['ocean', 'heritage'],
  mode: ['day', 'dark', 'system'],
  auto_lock: ['immediate', '1m', '5m'],
};

export function encodeSetting<K extends SettingKey>(_key: K, value: Settings[K]): string {
  return value === null ? '' : String(value);
}

/** Decode a stored string; anything unexpected falls back to the default. */
export function decodeSetting<K extends SettingKey>(key: K, raw: string | undefined): Settings[K] {
  const def = DEFAULT_SETTINGS[key];
  if (raw === undefined) return def;
  const allowed = ENUMS[key];
  if (allowed) return (allowed.includes(raw) ? raw : def) as Settings[K];
  if (typeof def === 'boolean') {
    if (raw === 'true') return true as Settings[K];
    if (raw === 'false') return false as Settings[K];
    return def;
  }
  if (typeof def === 'string') return raw as Settings[K];
  if (key === 'onboarding_step') {
    const n = Number(raw);
    return (Number.isInteger(n) && n >= 1 && n <= ONBOARDING_STEPS ? n : def) as Settings[K];
  }
  if (key === 'lock_fails' || key === 'lock_level') {
    const n = Number(raw);
    return (Number.isInteger(n) && n >= 0 && n < 100 ? n : def) as Settings[K];
  }
  // nullable timestamps
  if (raw === '') return null as Settings[K];
  const n = Number(raw);
  return (Number.isSafeInteger(n) ? n : def) as Settings[K];
}

export function decodeSettings(rows: readonly { key: string; value: string }[]): Settings {
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const out = { ...DEFAULT_SETTINGS };
  for (const key of Object.keys(DEFAULT_SETTINGS) as SettingKey[]) {
    (out as Record<SettingKey, unknown>)[key] = decodeSetting(key, map.get(key));
  }
  return out;
}
