/**
 * Screen 7 sheets: edit name (new UI), 7G auto-lock, 7L erase all data.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Vibration, View } from 'react-native';

import { copy } from '@/copy';
import { eraseDatabase } from '@/db/client';
import { useDb, useDbRestart } from '@/db/DbProvider';
import { getSettings, setSetting } from '@/db/queries/settings';
import { cleanName, NAME_MAX } from '@/domain/career';
import { PIN_LENGTH } from '@/domain/pin';
import { clearExportCache } from '@/platform/files';
import { askBiometric, biometricReady } from '@/security/deviceAuth';
import { checkPin, deletePin } from '@/security/pinStore';
import { useDataStore } from '@/state/dataStore';
import { useLockStore } from '@/state/lockStore';
import { ON_PATTERN, useTheme } from '@/theme';

import { AppText } from '../AppText';
import { Badge } from '../Badge';
import { Button } from '../Button';
import { Icon } from '../Icon';
import { InfoBox } from '../InfoBox';
import { Input } from '../Input';
import { Keypad, PinDots, type PinKey } from '../Keypad';
import { Sheet } from '../Sheet';
import { Tile } from '../Tile';
import { useToast } from '../Toast';
import { SheetTitle } from './parts';

const P = copy.profile;

/* ---------------- Name (new UI) ---------------- */

export function NameSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} testID="name-sheet">
      {open ? <NameBody onClose={onClose} /> : null}
    </Sheet>
  );
}

function NameBody({ onClose }: { onClose: () => void }) {
  const { db } = useDb();
  const toast = useToast();
  const bump = useDataStore((s) => s.bump);
  const [name, setName] = useState(() => getSettings(db).profile_name);
  const save = () => {
    setSetting(db, 'profile_name', cleanName(name));
    bump();
    toast.show(P.nameSheet.saved);
    onClose();
  };
  return (
    <View style={styles.body}>
      <SheetTitle title={P.nameSheet.title} sub={P.nameSheet.sub} onClose={onClose} />
      <Input
        label={P.nameSheet.label}
        icon="user"
        value={name}
        onChangeText={setName}
        placeholder={P.nameSheet.ph}
        maxLength={NAME_MAX}
        counter={`${name.length}/${NAME_MAX}`}
        testID="name-input"
      />
      <Button label={P.nameSheet.save} onPress={save} testID="name-save" />
    </View>
  );
}

/* ---------------- 7G · Auto-lock ---------------- */

type AutoLock = 'immediate' | '1m' | '5m';

export function AutoLockSheet({
  open,
  value,
  onPick,
  onClose,
}: {
  open: boolean;
  value: AutoLock;
  onPick: (v: AutoLock) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const S = P.autoLockSheet;
  return (
    <Sheet open={open} onClose={onClose} testID="autolock-sheet">
      <View style={styles.body}>
        <SheetTitle title={S.title} onClose={onClose} />
        <View style={[styles.list, { borderColor: t.c.border, backgroundColor: t.c.surface }]}>
          {S.options.map((o, i) => {
            const on = o.key === value;
            return (
              <Pressable
                key={o.key}
                onPress={() => onPick(o.key as AutoLock)}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                style={[styles.option, i > 0 && { borderTopWidth: 1, borderTopColor: t.c.border }]}
                testID={`autolock-${o.key}`}
              >
                {on ? (
                  <View style={[styles.radio, { backgroundColor: t.c.brand }]}>
                    <Icon name="check" size={12} color="onBrand" />
                  </View>
                ) : (
                  <View style={[styles.radio, { borderWidth: 1.5, borderColor: t.c.strong }]} />
                )}
                <View style={styles.flex1}>
                  <View style={styles.rowGap6}>
                    <AppText weight={on ? 'semibold' : 'medium'}>{o.label}</AppText>
                    {o.tag ? <Badge label={o.tag} tone="inc" /> : null}
                  </View>
                  <AppText variant="caption" weight="regular" color="sub">
                    {o.sub}
                  </AppText>
                </View>
              </Pressable>
            );
          })}
        </View>
        <Button label={S.done} onPress={onClose} testID="autolock-done" />
      </View>
    </Sheet>
  );
}

/* ---------------- 7L · Erase all data ---------------- */

export function EraseSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} snapPoints={['90%']} testID="erase-sheet">
      {open ? <EraseBody onClose={onClose} /> : null}
    </Sheet>
  );
}

export function EraseBody({ onClose }: { onClose: () => void }) {
  const t = useTheme();
  const opened = useDb();
  const restart = useDbRestart();
  const setAuthBusy = useLockStore((s) => s.setAuthBusy);
  const E = P.erase;
  const [word, setWord] = useState('');
  const [stage, setStage] = useState<'type' | 'pin' | 'erasing'>('type');
  const [digits, setDigits] = useState('');
  const [wrong, setWrong] = useState(false);
  const [shake, setShake] = useState(0);
  const [bio, setBio] = useState(false);
  const ready = word.trim().toUpperCase() === E.word;

  const doErase = async () => {
    setStage('erasing');
    await deletePin();
    await clearExportCache();
    await eraseDatabase(opened);
    useLockStore.setState({ locked: true });
    restart();
    router.replace('/');
  };

  const tryBio = async () => {
    setAuthBusy(true);
    const ok = await askBiometric(E.bioPrompt, copy.lock.bioCancel);
    setAuthBusy(false);
    if (ok) await doErase();
  };

  const start = async () => {
    if (!ready) return;
    const bioOn = getSettings(opened.db).biometric_enabled && (await biometricReady());
    setBio(bioOn);
    setStage('pin');
    if (bioOn) void tryBio();
  };

  const onKey = (k: PinKey) => {
    if (stage !== 'pin') return;
    if (k === 'bio') return void tryBio();
    if (k === 'del') return setDigits((d) => d.slice(0, -1));
    const next = (digits + k).slice(0, PIN_LENGTH);
    setDigits(next);
    setWrong(false);
    if (next.length === PIN_LENGTH) {
      void checkPin(next).then((ok) => {
        if (ok) return doErase();
        Vibration.vibrate(180);
        setWrong(true);
        setShake((n) => n + 1);
        setDigits('');
      });
    }
  };

  if (stage !== 'type') {
    return (
      <View style={[styles.body, { alignItems: 'stretch' }]} testID="erase-pin">
        <SheetTitle title={E.pinTitle} onClose={onClose} />
        <View style={{ alignItems: 'center', gap: 12 }}>
          <PinDots filled={digits.length} error={wrong} shakeKey={shake} />
          {stage === 'erasing' ? (
            <View style={styles.rowGap6}>
              <ActivityIndicator color={t.c.exp} />
              <AppText variant="caption" color="exp">
                {E.erasing}
              </AppText>
            </View>
          ) : wrong ? (
            <AppText variant="caption" color="exp">
              {E.wrong}
            </AppText>
          ) : null}
        </View>
        <Keypad onKey={onKey} biometric={bio} disabled={stage === 'erasing'} />
      </View>
    );
  }

  return (
    <View style={styles.body} testID="erase-form">
      <View style={styles.center}>
        <Tile icon="alert" size={60} iconSize={28} bg="expSoft" fg="exp" radius={30} />
        <AppText variant="section" align="center" style={{ fontSize: 18 }}>
          {E.title}
        </AppText>
        <AppText variant="caption" weight="regular" color="sub" align="center">
          {E.body}
        </AppText>
      </View>
      <InfoBox icon="alert" bg="expSoft" fg="exp">
        <AppText>
          <AppText weight="semibold">{E.warnBold}</AppText>
          {E.warn}
        </AppText>
      </InfoBox>
      <Button
        label={E.backupFirst}
        icon="key"
        variant="secondary"
        onPress={() => {
          onClose();
          router.push('/reports');
        }}
        testID="erase-backup"
      />
      <Input
        label={E.type}
        value={word}
        onChangeText={setWord}
        autoCapitalize="characters"
        autoCorrect={false}
        placeholder={E.word}
        maxLength={10}
        testID="erase-word"
      />
      <Pressable
        onPress={() => void start()}
        disabled={!ready}
        accessibilityRole="button"
        accessibilityState={{ disabled: !ready }}
        style={[styles.danger, { backgroundColor: t.c.exp, opacity: ready ? 1 : 0.4 }]}
        testID="erase-go"
      >
        <Icon name="trash" size={20} color={{ raw: ON_PATTERN.ink }} />
        <AppText weight="semibold" style={{ color: ON_PATTERN.ink }}>
          {E.cta}
        </AppText>
      </Pressable>
      <AppText variant="caption" weight="regular" color="muted" align="center">
        {E.confirmWith}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 16 },
  flex1: { flex: 1 },
  rowGap6: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  list: { borderRadius: 18, borderWidth: 1, paddingHorizontal: 14 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { alignItems: 'center', gap: 10, paddingTop: 6 },
  danger: {
    height: 52,
    borderRadius: 14,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
