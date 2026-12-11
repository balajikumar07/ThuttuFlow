/**
 * 7F Change PIN: current → new → confirm. A wrong current PIN counts towards the same
 * lockout as the lock screen (brief §5a), so this can't be used to guess the PIN.
 * "Forgot it?" uses Android's own fingerprint / screen-lock check, as in Forgot PIN (0E).
 */
import { router } from 'expo-router';
import { useEffect, useReducer, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Vibration, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Icon, Keypad, PinDots, Tile, type PinKey } from '@/components';
import { StepPills } from '@/components/StepPills';
import { SubHeader } from '@/components/SubHeader';
import { useToast } from '@/components/Toast';
import { copy } from '@/copy';
import { useDb } from '@/db/DbProvider';
import { getSettings, setSetting } from '@/db/queries/settings';
import {
  formatCountdown,
  isLockedOut,
  LOCK_CLEAR,
  registerFailure,
  remainingMs,
  type LockState,
} from '@/domain/lockout';
import { PIN_LENGTH, PIN_SETUP_START, pinSetupReducer, type PinSetupKey } from '@/domain/pin';
import { askDevice } from '@/security/deviceAuth';
import { checkPin, savePin } from '@/security/pinStore';
import { useLockStore } from '@/state/lockStore';
import { RADIUS, SCREEN_PAD, useTheme } from '@/theme';

const C = copy.profile.pin;

export default function ChangePin() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { db } = useDb();
  const toast = useToast();
  const setAuthBusy = useLockStore((s) => s.setAuthBusy);

  const readLock = (): LockState => {
    const s = getSettings(db);
    return { fails: s.lock_fails, level: s.lock_level, until: s.lock_until };
  };
  const writeLock = (s: LockState) => {
    setSetting(db, 'lock_fails', s.fails);
    setSetting(db, 'lock_level', s.level);
    setSetting(db, 'lock_until', s.until);
  };

  const [verified, setVerified] = useState(false);
  const [digits, setDigits] = useState('');
  const [wrong, setWrong] = useState(false);
  const [shake, setShake] = useState(0);
  const [busy, setBusy] = useState(false);
  const [lock, setLock] = useState<LockState>(readLock);
  const [now, setNow] = useState(() => Date.now());
  const [s, press] = useReducer(pinSetupReducer, PIN_SETUP_START);
  const [saving, setSaving] = useState(false);
  const saved = useRef(false);

  const out = isLockedOut(lock, now);
  useEffect(() => {
    if (!lock.until) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [lock.until]);

  useEffect(() => {
    if (!s.done || saved.current) return;
    saved.current = true;
    setSaving(true);
    void savePin(s.done).then(() => {
      toast.show(C.saved);
      router.back();
    });
  }, [s.done, toast]);

  const submitCurrent = async (pin: string) => {
    setBusy(true);
    const ok = await checkPin(pin);
    setBusy(false);
    if (ok) {
      writeLock(LOCK_CLEAR);
      setVerified(true);
      setDigits('');
      return;
    }
    Vibration.vibrate(180);
    const next = registerFailure(lock, Date.now());
    writeLock(next);
    setLock(next);
    setNow(Date.now());
    setWrong(true);
    setShake((n) => n + 1);
    setDigits('');
  };

  const onKey = (k: PinKey) => {
    if (k === 'bio') return;
    if (verified) {
      if (!saving) press(k as PinSetupKey);
      return;
    }
    if (busy || out) return;
    if (k === 'del') return setDigits((d) => d.slice(0, -1));
    setWrong(false);
    const next = (digits + k).slice(0, PIN_LENGTH);
    setDigits(next);
    if (next.length === PIN_LENGTH) void submitCurrent(next);
  };

  const forgot = async () => {
    setAuthBusy(true);
    const ok = await askDevice(C.verifyPrompt);
    setAuthBusy(false);
    if (ok) {
      writeLock(LOCK_CLEAR);
      setVerified(true);
      setDigits('');
    }
  };

  const step = !verified ? 0 : s.stage === 'enter' && s.error?.kind !== 'mismatch' ? 1 : 2;
  const title = [C.currentTitle, C.newTitle, C.confirmTitle][step]!;
  const sub = [C.currentSub, C.newSub, C.confirmSub][step]!;
  const err = verified ? s.error : null;
  const filled = verified ? s.digits.length : digits.length;

  return (
    <View
      style={[styles.root, { backgroundColor: t.c.canvas, paddingTop: insets.top }]}
      testID="change-pin"
    >
      <View style={styles.pad}>
        <SubHeader title={C.title} onBack={() => router.back()} />
      </View>
      <View style={styles.mid}>
        <StepPills labels={C.steps} current={step} />
        <Tile icon="keypad" size={64} iconSize={28} bg="brandSoft" fg="link" radius={20} />
        <View style={{ alignItems: 'center', gap: 4 }}>
          <AppText variant="section" testID="pin-title">
            {title}
          </AppText>
          <AppText variant="caption" weight="regular" color="sub">
            {sub}
          </AppText>
        </View>
        <PinDots filled={wrong || err ? PIN_LENGTH : filled} error={wrong || !!err} shakeKey={verified ? s.shake : shake} />
        {saving || busy ? (
          <View style={styles.rowGap6}>
            <ActivityIndicator size="small" color={t.c.brand} />
            {saving ? (
              <AppText variant="caption" color="muted">
                {C.saving}
              </AppText>
            ) : null}
          </View>
        ) : out ? (
          <View style={[styles.pill, { backgroundColor: t.c.warnSoft }]}>
            <Icon name="hour" size={16} color="warn" />
            <AppText variant="caption" color="warn">
              {C.paused(formatCountdown(remainingMs(lock, now)))}
            </AppText>
          </View>
        ) : wrong ? (
          <View style={[styles.pill, { backgroundColor: t.c.expSoft }]} testID="pin-wrong">
            <Icon name="alert" size={16} color="exp" />
            <AppText variant="caption" color="exp">
              {C.wrong}
            </AppText>
          </View>
        ) : err ? (
          <View style={[styles.pill, { backgroundColor: err.kind === 'mismatch' ? t.c.expSoft : t.c.warnSoft }]}>
            <Icon name="alert" size={16} color={err.kind === 'mismatch' ? 'exp' : 'warn'} />
            <AppText variant="caption" color={err.kind === 'mismatch' ? 'exp' : 'warn'}>
              {err.kind === 'mismatch'
                ? copy.onboarding.pinSheet.mismatch
                : copy.onboarding.pinSheet.weak(err.pin)}
            </AppText>
          </View>
        ) : !verified ? (
          <Pressable onPress={() => void forgot()} accessibilityRole="button" testID="pin-forgot">
            <AppText variant="caption" weight="semibold" color="link">
              {C.forgot}
            </AppText>
          </Pressable>
        ) : null}
      </View>
      <View style={[styles.pad, { paddingBottom: insets.bottom + 14 }]}>
        <Keypad onKey={onKey} disabled={saving || busy || (!verified && out)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  pad: { paddingHorizontal: SCREEN_PAD },
  mid: { flex: 1, alignItems: 'center', gap: 18, paddingTop: 24 },
  rowGap6: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
});
