/**
 * 8F Export encrypted backup: what's inside, password + strength + confirm, hint, file name.
 * Creates the .thuttu file on the phone, then lets the user save it to a folder or share it.
 * The password is never stored; Thuttu cannot recover it.
 */
import Constants from 'expo-constants';
import { getRandomBytes } from 'expo-crypto';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import type { IconName } from '@/components/iconNames';
import { Input } from '@/components/Input';
import { SheetTitle } from '@/components/profile/parts';
import { Sheet } from '@/components/Sheet';
import { useToast } from '@/components/Toast';
import { copy } from '@/copy';
import { backupCounts, dumpAll, SCHEMA_VERSION } from '@/db/backup';
import { useDb } from '@/db/DbProvider';
import { getSettings, setSetting } from '@/db/queries/settings';
import { calibrateBackupRounds, encryptBackup, HINT_MAX } from '@/domain/backup';
import { nowMs } from '@/domain/dates';
import { formatBytes } from '@/domain/files';
import { BACKUP_PW_MIN, backupName, passwordStrength } from '@/domain/reports';
import { clearExportCache, saveToFolder, shareFile, writeTemp } from '@/platform/files';
import { useDataStore } from '@/state/dataStore';
import { useTheme } from '@/theme';

const B = copy.backup;
const MIME = 'application/octet-stream';

export function BackupSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} snapPoints={['92%']} testID="backup-sheet">
      {open ? <BackupBody onClose={onClose} /> : null}
    </Sheet>
  );
}

/** Makes a safe file name ending in .thuttu. */
export function cleanBackupName(s: string, fallback: string): string {
  const base = s
    .replace(/\.thuttu$/i, '')
    .replace(/[^A-Za-z0-9._-]/g, '')
    .slice(0, 60);
  return base ? `${base}.thuttu` : fallback;
}

export function BackupBody({ onClose }: { onClose: () => void }) {
  const t = useTheme();
  const { db } = useDb();
  const toast = useToast();
  const bump = useDataStore((s) => s.bump);
  const [now] = useState(nowMs);
  const counts = useMemo(() => backupCounts(db), [db]);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [show, setShow] = useState(false);
  const [hint, setHint] = useState('');
  const [name, setName] = useState(() => backupName(now));
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [ready, setReady] = useState<{ bytes: Uint8Array; name: string } | null>(null);

  const strength = passwordStrength(pw);
  const match = pw2.length > 0 && pw === pw2;
  const hintBad = hint.trim().length > 0 && pw.length > 0 && hint.toLowerCase().includes(pw.toLowerCase());
  const canCreate = strength.level > 0 && match && !hintBad && !busy;

  const rows: [IconName, string, string][] = [
    ['list', B.rows.tx, counts.transactions.toLocaleString('en-IN')],
    ['card', B.rows.accounts, String(counts.accounts)],
    ['hour', B.rows.borrowed, String(counts.borrowings)],
    ['briefcase', B.rows.career, ''],
  ];

  const create = async () => {
    setTried(true);
    if (!canCreate) return;
    setBusy(true);
    // Let the spinner paint before the key derivation starts.
    await new Promise((r) => setTimeout(r, 30));
    try {
      const bytes = await encryptBackup(dumpAll(db), {
        password: pw,
        hint,
        rounds: calibrateBackupRounds(() => Date.now()),
        createdAt: nowMs(),
        appVersion: Constants.expoConfig?.version ?? '0',
        schema: SCHEMA_VERSION,
        randomBytes: getRandomBytes,
      });
      setPw('');
      setPw2('');
      setReady({ bytes, name: cleanBackupName(name, backupName(now)) });
    } catch {
      toast.show(B.failed);
    } finally {
      setBusy(false);
    }
  };

  const finish = (size: number, fileName: string) => {
    setSetting(db, 'last_backup_ts', nowMs());
    setSetting(db, 'last_backup_size', size);
    setSetting(db, 'backup_snooze_until', null);
    bump();
    toast.show(B.done(fileName));
    onClose();
  };

  const save = async () => {
    if (!ready) return;
    try {
      const dir = await saveToFolder(getSettings(db).export_dir_uri, ready.name, MIME, ready.bytes);
      if (!dir) return toast.show(copy.reports.saveCancelled);
      setSetting(db, 'export_dir_uri', dir);
      finish(ready.bytes.length, ready.name);
    } catch {
      toast.show(copy.reports.saveFailed);
    }
  };

  const share = async () => {
    if (!ready) return;
    try {
      await clearExportCache();
      await shareFile(writeTemp(ready.name, ready.bytes), MIME, B.title);
      finish(ready.bytes.length, ready.name);
    } catch {
      toast.show(copy.reports.shareFailed);
    }
  };

  if (ready) {
    return (
      <View style={{ gap: 18 }} testID="backup-ready">
        <SheetTitle title={B.saveOrShare} onClose={onClose} />
        <View style={[styles.file, { backgroundColor: t.c.subtle }]}>
          <Icon name="key" size={22} color="link" />
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText weight="semibold" numberOfLines={1}>
              {ready.name}
            </AppText>
            <AppText variant="caption" weight="regular" color="sub">
              {formatBytes(ready.bytes.length)}
            </AppText>
          </View>
        </View>
        <AppText variant="caption" weight="regular" color="sub">
          {B.saveOrShareBody}
        </AppText>
        <Button label={B.save} icon="folder" onPress={() => void save()} testID="backup-save" />
        <Button
          label={B.shareIt}
          icon="share"
          variant="secondary"
          onPress={() => void share()}
          testID="backup-share"
        />
      </View>
    );
  }

  const eye = (
    <Pressable
      onPress={() => setShow((v) => !v)}
      accessibilityRole="button"
      accessibilityLabel={show ? B.hide : B.show}
      hitSlop={10}
      testID="backup-eye"
    >
      <Icon name={show ? 'eyeOff' : 'eye'} size={18} color="muted" />
    </Pressable>
  );
  const barColor = strength.level <= 1 ? t.c.exp : strength.level === 2 ? t.c.warn : t.c.inc;

  return (
    <View style={{ gap: 18 }} testID="backup-form">
      <SheetTitle title={B.title} sub={B.sub} onClose={onClose} />
      <Card style={styles.list}>
        {rows.map(([icon, label, value], i) => (
          <View
            key={label}
            style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: t.c.border }]}
          >
            <Icon name={icon} size={18} color="sub" />
            <AppText style={{ flex: 1 }}>{label}</AppText>
            <AppText variant="caption" color="muted">
              {value}
            </AppText>
            <Icon name="check" size={16} color="inc" />
          </View>
        ))}
      </Card>
      <View style={{ gap: 6 }}>
        <Input
          label={B.password}
          icon="lock"
          value={pw}
          onChangeText={setPw}
          secureTextEntry={!show}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          importantForAutofill="no"
          right={eye}
          error={tried && strength.level === 0 ? B.min(BACKUP_PW_MIN) : undefined}
          testID="backup-pw"
        />
        {pw.length > 0 ? (
          <>
            <View style={styles.bars}>
              {[1, 2, 3, 4].map((n) => (
                <View
                  key={n}
                  style={[
                    styles.bar,
                    { backgroundColor: n <= strength.level ? barColor : t.c.strong },
                  ]}
                />
              ))}
            </View>
            <AppText variant="caption" style={{ color: barColor }} testID="backup-strength">
              {strength.level === 0 ? B.min(BACKUP_PW_MIN) : B.strength(strength.label, pw.length)}
            </AppText>
          </>
        ) : null}
      </View>
      <View style={{ gap: 6 }}>
        <Input
          label={B.confirm}
          icon="lock"
          value={pw2}
          onChangeText={setPw2}
          secureTextEntry={!show}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          importantForAutofill="no"
          right={match ? <Icon name="checkCircle" size={18} color="inc" /> : undefined}
          testID="backup-pw2"
        />
        {pw2.length > 0 ? (
          <View style={styles.matchRow}>
            <Icon name={match ? 'check' : 'x'} size={14} color={match ? 'inc' : 'exp'} />
            <AppText variant="caption" color={match ? 'inc' : 'exp'} testID="backup-match">
              {match ? B.match : B.noMatch}
            </AppText>
          </View>
        ) : null}
      </View>
      <View style={[styles.warn, { backgroundColor: t.c.warnSoft }]}>
        <Icon name="shieldAlert" size={20} color="warn" />
        <AppText style={{ flex: 1 }}>
          <AppText weight="semibold">{B.warnBold}</AppText>
          {B.warn}
        </AppText>
      </View>
      <Input
        label={B.hint}
        icon="help"
        value={hint}
        onChangeText={(v) => setHint(v.slice(0, HINT_MAX))}
        placeholder={B.hintPh}
        help={B.hintHelp}
        error={hintBad ? B.hintHasPw : undefined}
        testID="backup-hint"
      />
      <Input
        label={B.file}
        icon="note"
        value={name}
        onChangeText={setName}
        autoCapitalize="none"
        autoCorrect={false}
        testID="backup-name"
      />
      {busy ? (
        <View style={styles.busy}>
          <ActivityIndicator color={t.c.brand} />
          <AppText color="sub">{B.encrypting}</AppText>
        </View>
      ) : (
        <Button
          label={B.create('')}
          icon="lock"
          onPress={() => void create()}
          disabled={!canCreate}
          testID="backup-create"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: 14, paddingVertical: 4, boxShadow: 'none' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 },
  bars: { flexDirection: 'row', gap: 4 },
  bar: { flex: 1, height: 4, borderRadius: 2 },
  matchRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  warn: {
    flexDirection: 'row',
    gap: 12,
    padding: 12,
    paddingRight: 14,
    borderRadius: 14,
    alignItems: 'flex-start',
  },
  file: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16 },
  busy: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, height: 52 },
});
