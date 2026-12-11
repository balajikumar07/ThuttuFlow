/**
 * 8G Restore backup: pick a .thuttu file, enter its password, confirm, restore and restart.
 * Restore runs in one transaction (db/backup.ts): a wrong password or a damaged file changes
 * nothing. Also opened from the lock screen (0H), where the user then sets a new PIN.
 */
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { SheetTitle } from '@/components/profile/parts';
import { Sheet } from '@/components/Sheet';
import { Tile } from '@/components/Tile';
import { copy } from '@/copy';
import { restoreAll, SCHEMA_VERSION } from '@/db/backup';
import { useDb } from '@/db/DbProvider';
import { BackupError, decryptBackup, readBackupHeader, type BackupHeader } from '@/domain/backup';
import { formatLongDateTime } from '@/domain/dates';
import { formatBytes } from '@/domain/files';
import { pickFile } from '@/platform/files';
import { useTheme } from '@/theme';

const R = copy.restore;
type ErrKey = keyof typeof R.errors;

export interface RestoreSheetProps {
  open: boolean;
  onClose: () => void;
  /** Called after the data was replaced. */
  onRestored: () => void;
  /** Lock-screen variant (0H): mentions the new PIN step. */
  locked?: boolean;
}

export function RestoreSheet({ open, onClose, onRestored, locked }: RestoreSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} snapPoints={['88%']} testID="restore-sheet">
      {open ? <RestoreBody onClose={onClose} onRestored={onRestored} locked={locked} /> : null}
    </Sheet>
  );
}

interface Picked {
  name: string;
  size: number;
  bytes: Uint8Array;
  header: BackupHeader;
}

export function RestoreBody({
  onClose,
  onRestored,
  locked,
  pick = pickFile,
}: Omit<RestoreSheetProps, 'open'> & { pick?: typeof pickFile }) {
  const t = useTheme();
  const { db } = useDb();
  const [file, setFile] = useState<Picked | null>(null);
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ErrKey | null>(null);

  const choose = async () => {
    setErr(null);
    let f: Awaited<ReturnType<typeof pickFile>>;
    try {
      f = await pick();
    } catch {
      return setErr('read');
    }
    if (!f) return;
    try {
      const header = readBackupHeader(f.bytes);
      if (header.schema > SCHEMA_VERSION) {
        setFile(null);
        return setErr('newer');
      }
      setFile({ ...f, size: f.size || f.bytes.length, header });
    } catch (e) {
      setFile(null);
      setErr(e instanceof BackupError ? e.code : 'read');
    }
  };

  const restore = async () => {
    if (!file || !pw || !agree || busy) return;
    setBusy(true);
    setErr(null);
    await new Promise((r) => setTimeout(r, 30));
    try {
      const { payload } = await decryptBackup(file.bytes, pw, SCHEMA_VERSION);
      restoreAll(db, payload);
      setPw('');
      onRestored();
    } catch (e) {
      setErr(e instanceof BackupError ? e.code : 'damaged');
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 18 }} testID="restore-form">
      <SheetTitle title={R.title} sub={R.sub} onClose={onClose} />
      <View style={{ gap: 8 }}>
        <AppText variant="caption" color="sub">
          {R.file}
        </AppText>
        <Pressable onPress={() => void choose()} accessibilityRole="button" testID="restore-pick">
          <Card
            style={[
              styles.file,
              { borderColor: file ? t.c.brand : t.c.border, borderStyle: file ? 'solid' : 'dashed' },
            ]}
          >
            <Tile icon={file ? 'key' : 'upload'} size={40} iconSize={20} radius={12} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <AppText weight="semibold" numberOfLines={1}>
                {file ? file.name : R.pick}
              </AppText>
              <AppText variant="caption" weight="regular" color="sub" numberOfLines={1}>
                {file
                  ? R.created(formatBytes(file.size), formatLongDateTime(file.header.createdAt))
                  : R.pickSub}
              </AppText>
            </View>
            {file ? (
              <AppText variant="caption" color="link" weight="semibold">
                {R.change}
              </AppText>
            ) : null}
          </Card>
        </Pressable>
        {file?.header.hint ? (
          <AppText variant="caption" weight="regular" color="sub" testID="restore-hint">
            {R.hint(file.header.hint)}
          </AppText>
        ) : null}
      </View>
      {file ? (
        <Input
          label={R.password}
          icon="lock"
          value={pw}
          onChangeText={(v) => {
            setPw(v);
            if (err === 'password') setErr(null);
          }}
          secureTextEntry={!show}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          importantForAutofill="no"
          right={
            <Pressable
              onPress={() => setShow((v) => !v)}
              accessibilityRole="button"
              accessibilityLabel={show ? copy.backup.hide : copy.backup.show}
              hitSlop={10}
            >
              <Icon name={show ? 'eyeOff' : 'eye'} size={18} color="muted" />
            </Pressable>
          }
          testID="restore-pw"
        />
      ) : null}
      {err ? (
        <View style={styles.errRow} testID="restore-error">
          <Icon name="alert" size={16} color="exp" />
          <AppText variant="caption" color="exp" style={{ flex: 1 }}>
            {R.errors[err]}
          </AppText>
        </View>
      ) : null}
      <View style={[styles.warn, { backgroundColor: t.c.expSoft }]}>
        <Icon name="alert" size={20} color="exp" />
        <AppText style={{ flex: 1 }}>
          {R.warn1}
          <AppText weight="semibold">{R.warnBold}</AppText>
          {R.warn2}
          {locked ? ` ${R.lockedNote}` : ''}
        </AppText>
      </View>
      <Pressable
        onPress={() => setAgree((v) => !v)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: agree }}
        style={styles.agree}
        testID="restore-agree"
      >
        <View
          style={[
            styles.box,
            agree
              ? { backgroundColor: t.c.brand }
              : { borderWidth: 1.5, borderColor: t.c.strong },
          ]}
        >
          {agree ? <Icon name="check" size={14} color="onBrand" /> : null}
        </View>
        <AppText style={{ flex: 1 }}>{R.agree}</AppText>
      </Pressable>
      {busy ? (
        <View style={styles.busy}>
          <ActivityIndicator color={t.c.brand} />
          <AppText color="sub">{R.working}</AppText>
        </View>
      ) : (
        <Button
          label={R.go}
          icon="upload"
          onPress={() => void restore()}
          disabled={!file || !pw || !agree}
          style={{ backgroundColor: t.c.exp }}
          testID="restore-go"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  file: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderWidth: 1.5, boxShadow: 'none' },
  errRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  warn: {
    flexDirection: 'row',
    gap: 12,
    padding: 12,
    paddingRight: 14,
    borderRadius: 14,
    alignItems: 'flex-start',
  },
  agree: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  box: { width: 22, height: 22, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  busy: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, height: 52 },
});
