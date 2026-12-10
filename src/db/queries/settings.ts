import { settings } from '../schema';
import type { AppDb } from '../client';
import { decodeSettings, encodeSetting, type SettingKey, type Settings } from '../settingsKeys';

export function getSettings(db: AppDb): Settings {
  return decodeSettings(db.select().from(settings).all());
}

export function setSetting<K extends SettingKey>(db: AppDb, key: K, value: Settings[K]): void {
  const v = encodeSetting(key, value);
  db.insert(settings)
    .values({ key, value: v })
    .onConflictDoUpdate({ target: settings.key, set: { value: v } })
    .run();
}
