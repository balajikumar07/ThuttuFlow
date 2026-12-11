/**
 * Screen 0: App lock (0A–0D) and Forgot PIN (0E–0H).
 * - 0A biometric prompt opens by itself when biometrics are on.
 * - 0B/0C PIN: wrong PIN shakes the dots and vibrates, then clears.
 * - 0D: 5 wrong PINs pause 30 s, then 1 m, 5 m, 15 m. Saved in settings, so closing the app
 *   does not skip the wait. Data is never wiped.
 * - Forgot PIN: Android's own fingerprint / screen-lock check, then a new PIN. No email, no server.
 */
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Vibration,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { copy } from '@/copy';
import { eraseDatabase } from '@/db/client';
import { useDb, useDbRestart } from '@/db/DbProvider';
import { getSettings, setSetting } from '@/db/queries/settings';
import {
  formatCountdown,
  formatPause,
  isLockedOut,
  LOCK_CLEAR,
  nextPauseMs,
  registerFailure,
  remainingMs,
  type LockState,
} from '@/domain/lockout';
import { PIN_LENGTH, PIN_SETUP_START, pinSetupReducer, type PinSetupKey } from '@/domain/pin';
import { askBiometric, askDevice, biometricReady, deviceSecure } from '@/security/deviceAuth';
import { checkPin, deletePin, savePin } from '@/security/pinStore';
import { useLockStore } from '@/state/lockStore';
import { ON_PATTERN, RADIUS, SCREEN_PAD, useTheme } from '@/theme';

import { AppText } from '../AppText';
import { Button } from '../Button';
import { Card } from '../Card';
import { Icon } from '../Icon';
import type { IconName } from '../iconNames';
import { InfoBox } from '../InfoBox';
import { Keypad, PinDots, type PinKey } from '../Keypad';
import { StepPills } from '../StepPills';
import { Tile } from '../Tile';
import { RestoreSheet } from '../reports/RestoreSheet';
import { LockHead } from './LockHead';

const L = copy.lock;

type Stage = 'bio' | 'pin' | 'forgot' | 'newpin' | 'done' | 'cant';

function readLock(db: ReturnType<typeof useDb>['db']): LockState {
  const s = getSettings(db);
  return { fails: s.lock_fails, level: s.lock_level, until: s.lock_until };
}

function writeLock(db: ReturnType<typeof useDb>['db'], s: LockState) {
  setSetting(db, 'lock_fails', s.fails);
  setSetting(db, 'lock_level', s.level);
  setSetting(db, 'lock_until', s.until);
}

export interface LockScreenProps {
  /** Rows kept, for 0G. */
  txCount: () => number;
}

export function LockScreen({ txCount }: LockScreenProps) {
  const t = useTheme();
  const opened = useDb();
  const { db } = opened;
  const restart = useDbRestart();
  const unlock = useLockStore((s) => s.unlock);
  const setAuthBusy = useLockStore((s) => s.setAuthBusy);
  const settings = getSettings(db);

  const [bio, setBio] = useState(false);
  const [stage, setStage] = useState<Stage>(settings.biometric_enabled ? 'bio' : 'pin');
  const prompted = useRef(false);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [fromRestore, setFromRestore] = useState(false);

  const runBio = useCallback(async () => {
    setAuthBusy(true);
    const ok = await askBiometric(L.bioPrompt, L.bioCancel);
    setAuthBusy(false);
    if (ok) {
      writeLock(db, LOCK_CLEAR);
      unlock();
    }
    return ok;
  }, [db, setAuthBusy, unlock]);

  useEffect(() => {
    let live = true;
    if (!settings.biometric_enabled) return;
    void biometricReady().then((ready) => {
      if (!live) return;
      setBio(ready);
      if (!ready) setStage('pin');
      else if (!prompted.current) {
        prompted.current = true;
        void runBio();
      }
    });
    return () => {
      live = false;
    };
  }, [settings.biometric_enabled, runBio]);

  const startForgot = async () => {
    setStage((await deviceSecure()) ? 'forgot' : 'cant');
  };

  const erase = () => {
    Alert.alert(L.eraseConfirmTitle, L.eraseConfirmBody, [
      { text: L.eraseCancel, style: 'cancel' },
      {
        text: L.eraseYes,
        style: 'destructive',
        onPress: () => {
          void (async () => {
            await deletePin();
            await eraseDatabase(opened);
            useLockStore.setState({ locked: true });
            restart();
          })();
        },
      },
    ]);
  };

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: t.c.canvas }]} testID="lock-screen">
      {stage === 'bio' ? (
        <BioStage
          onBio={() => void runBio()}
          onPin={() => setStage('pin')}
          autoLock={settings.auto_lock}
        />
      ) : null}
      {stage === 'pin' ? (
        <PinStage
          bio={bio}
          onBio={() => void runBio()}
          onForgot={() => void startForgot()}
          onUnlock={unlock}
        />
      ) : null}
      {stage === 'forgot' ? (
        <ForgotStage
          onBack={() => setStage('pin')}
          onVerified={() => setStage('newpin')}
          setAuthBusy={setAuthBusy}
        />
      ) : null}
      {stage === 'newpin' ? (
        <NewPinStage
          onSaved={() => {
            writeLock(db, LOCK_CLEAR);
            if (fromRestore) {
              // Fresh data from the backup: reopen everything, then unlock with the new PIN.
              useLockStore.setState({ locked: true });
              restart();
              return;
            }
            setStage('done');
          }}
        />
      ) : null}
      {stage === 'done' ? (
        <DoneStage count={txCount()} bioOn={settings.biometric_enabled} onOpen={unlock} />
      ) : null}
      {stage === 'cant' ? (
        <CantStage
          onBack={() => setStage('pin')}
          onErase={erase}
          onRestore={() => setRestoreOpen(true)}
        />
      ) : null}
      <RestoreSheet
        open={restoreOpen}
        locked
        onClose={() => setRestoreOpen(false)}
        onRestored={() => {
          setRestoreOpen(false);
          setFromRestore(true);
          setStage('newpin');
        }}
      />
    </View>
  );
}

/* ---------- 0A ---------- */
function BioStage({
  onBio,
  onPin,
  autoLock,
}: {
  onBio: () => void;
  onPin: () => void;
  autoLock: 'immediate' | '1m' | '5m';
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.fill} testID="lock-bio">
      <LockHead height={340} title={L.brand} emblem={76}>
        <View
          style={[
            styles.promise,
            { borderColor: ON_PATTERN.glassBorder, backgroundColor: ON_PATTERN.glassBg },
          ]}
        >
          <Icon name="lock" size={16} color={{ raw: ON_PATTERN.ink }} />
          <AppText variant="caption" style={{ color: ON_PATTERN.ink }}>
            {L.promise}
          </AppText>
        </View>
      </LockHead>
      <View style={styles.bioMid}>
        <Pressable
          onPress={onBio}
          accessibilityRole="button"
          accessibilityLabel={L.unlockBio}
          style={[
            styles.bioCircle,
            { backgroundColor: t.c.brandSoft, boxShadow: `0 0 0 1.5px ${t.c.brand}` },
          ]}
        >
          <Icon name="finger" size={40} color="link" />
        </Pressable>
        <AppText variant="section">{L.locked}</AppText>
        <AppText color="sub">{L.verify}</AppText>
      </View>
      <View style={[styles.bottom, { paddingBottom: insets.bottom + 14 }]}>
        <Button label={L.unlockBio} icon="finger" onPress={onBio} testID="lock-bio-btn" />
        <Button
          label={L.usePin}
          icon="keypad"
          variant="ghost"
          onPress={onPin}
          testID="lock-use-pin"
        />
        <View style={styles.row}>
          <Icon name="lock" size={16} color="muted" />
          <AppText variant="caption" color="muted">
            {L.autoLock(autoLock)}
          </AppText>
        </View>
      </View>
    </View>
  );
}

/* ---------- 0B / 0C / 0D ---------- */
function PinStage({
  bio,
  onBio,
  onForgot,
  onUnlock,
}: {
  bio: boolean;
  onBio: () => void;
  onForgot: () => void;
  onUnlock: () => void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { db } = useDb();
  const [lock, setLock] = useState<LockState>(() => readLock(db));
  const [digits, setDigits] = useState('');
  const [error, setError] = useState(false);
  const [shake, setShake] = useState(0);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const clearTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (clearTimer.current) clearTimeout(clearTimer.current);
    },
    [],
  );

  const out = isLockedOut(lock, now);
  useEffect(() => {
    if (!lock.until) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [lock.until]);

  const submit = async (pin: string) => {
    setBusy(true);
    const ok = await checkPin(pin);
    setBusy(false);
    if (ok) {
      writeLock(db, LOCK_CLEAR);
      onUnlock();
      return;
    }
    Vibration.vibrate(180);
    const next = registerFailure(lock, Date.now());
    writeLock(db, next);
    setLock(next);
    setNow(Date.now());
    setError(true);
    setShake((n) => n + 1);
    clearTimer.current = setTimeout(() => {
      setDigits('');
      setError(false);
    }, 650);
  };

  const onKey = (k: PinKey) => {
    if (busy || out || error) return;
    if (k === 'bio') return onBio();
    if (k === 'del') return setDigits((d) => d.slice(0, -1));
    const next = (digits + k).slice(0, PIN_LENGTH);
    setDigits(next);
    if (next.length === PIN_LENGTH) void submit(next);
  };

  return (
    <View style={styles.fill} testID="lock-pin">
      {out ? (
        <LockHead height={190} title={L.tooMany} sub={L.paused} />
      ) : (
        <LockHead height={190} title={L.pinTitle} sub={L.pinSub} />
      )}
      <View style={styles.pinMid}>
        <PinDots
          filled={error ? PIN_LENGTH : out ? 0 : digits.length}
          error={error}
          shakeKey={shake}
        />
        {out ? (
          <View style={{ alignItems: 'center', gap: 8 }}>
            <View style={[styles.pill, { backgroundColor: t.c.warnSoft }]} testID="lock-countdown">
              <Icon name="hour" size={16} color="warn" />
              <AppText variant="caption" color="warn">
                {L.tryIn(formatCountdown(remainingMs(lock, now)))}
              </AppText>
            </View>
            <AppText variant="caption" weight="regular" color="muted">
              {L.nextPause(formatPause(nextPauseMs(lock)))}
            </AppText>
          </View>
        ) : error ? (
          <View style={[styles.pill, { backgroundColor: t.c.expSoft }]} testID="lock-wrong">
            <Icon name="alert" size={16} color="exp" />
            <AppText variant="caption" color="exp">
              {L.wrong}
            </AppText>
          </View>
        ) : busy ? (
          <View style={styles.row}>
            <ActivityIndicator size="small" color={t.c.brand} />
            <AppText variant="caption" color="muted">
              {L.checking}
            </AppText>
          </View>
        ) : (
          <AppText variant="caption" color="muted" style={{ paddingVertical: 6 }}>
            {L.pinNever}
          </AppText>
        )}
      </View>
      <View style={[styles.bottomPad, { paddingBottom: insets.bottom + 14 }]}>
        <Keypad onKey={onKey} biometric={bio} disabled={out || busy} />
        <View style={styles.links}>
          {bio ? (
            <Button
              label={L.biometrics}
              icon="finger"
              variant="ghost"
              onPress={onBio}
              style={styles.flex1}
            />
          ) : null}
          <Button
            label={L.forgot}
            icon="help"
            variant="ghost"
            onPress={onForgot}
            style={styles.flex1}
            testID="lock-forgot"
          />
        </View>
      </View>
    </View>
  );
}

/* ---------- 0E ---------- */
function ForgotStage({
  onBack,
  onVerified,
  setAuthBusy,
}: {
  onBack: () => void;
  onVerified: () => void;
  setAuthBusy: (b: boolean) => void;
}) {
  const insets = useSafeAreaInsets();
  const [failed, setFailed] = useState(false);
  const verify = async () => {
    setAuthBusy(true);
    const ok = await askDevice(L.verifyPrompt);
    setAuthBusy(false);
    if (ok) onVerified();
    else setFailed(true);
  };
  const rows: [IconName, string, string][] = [
    ['shield', L.safeTitle, L.safeBody],
    ['phone', L.phoneTitle, L.phoneBody],
  ];
  return (
    <View style={styles.fill} testID="lock-forgot-stage">
      <LockHead height={170} title={L.resetTitle} emblem={48} />
      <ScrollView contentContainerStyle={styles.forgotBody}>
        <StepPills labels={L.steps} current={0} />
        <Card style={styles.infoCard}>
          {rows.map(([icon, title, body]) => (
            <View key={title} style={styles.infoRow}>
              <Tile icon={icon} size={36} iconSize={18} bg="brandSoft" fg="link" radius={10} />
              <View style={styles.flex1}>
                <AppText variant="body" weight="semibold">
                  {title}
                </AppText>
                <AppText variant="caption" weight="regular" color="sub">
                  {body}
                </AppText>
              </View>
            </View>
          ))}
        </Card>
        {failed ? (
          <InfoBox icon="alert" bg="expSoft" fg="exp">
            {L.verifyFailed}
          </InfoBox>
        ) : null}
      </ScrollView>
      <View style={[styles.bottom, { paddingBottom: insets.bottom + 14 }]}>
        <Button
          label={L.verifyBtn}
          icon="finger"
          onPress={() => void verify()}
          testID="lock-verify"
        />
        <Button label={L.back} variant="ghost" onPress={onBack} />
      </View>
    </View>
  );
}

/* ---------- 0F ---------- */
function NewPinStage({ onSaved }: { onSaved: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [s, press] = useReducer(pinSetupReducer, PIN_SETUP_START);
  const [saving, setSaving] = useState(false);
  const savedRef = useRef(false);

  useEffect(() => {
    if (!s.done || savedRef.current) return;
    savedRef.current = true;
    setSaving(true);
    void savePin(s.done).then(onSaved);
  }, [s.done, onSaved]);

  const err = s.error;
  const confirming = s.stage === 'confirm' || err?.kind === 'mismatch';
  return (
    <View style={styles.fill} testID="lock-newpin">
      <LockHead height={170} title={L.newPinTitle} emblem={48} />
      <View style={styles.pinMid}>
        <StepPills labels={L.steps} current={1} />
        <PinDots filled={err ? PIN_LENGTH : s.digits.length} error={!!err} shakeKey={s.shake} />
        {saving ? (
          <ActivityIndicator color={t.c.brand} />
        ) : err ? (
          <View
            style={[
              styles.pill,
              { backgroundColor: err.kind === 'mismatch' ? t.c.expSoft : t.c.warnSoft },
            ]}
          >
            <Icon name="alert" size={16} color={err.kind === 'mismatch' ? 'exp' : 'warn'} />
            <AppText variant="caption" color={err.kind === 'mismatch' ? 'exp' : 'warn'}>
              {err.kind === 'mismatch'
                ? copy.onboarding.pinSheet.mismatch
                : copy.onboarding.pinSheet.weak(err.pin)}
            </AppText>
          </View>
        ) : (
          <AppText
            variant="caption"
            weight="regular"
            color="muted"
            align="center"
            style={styles.help}
          >
            {confirming ? L.newPinConfirm : L.newPinHelp}
          </AppText>
        )}
      </View>
      <View style={[styles.bottomPad, { paddingBottom: insets.bottom + 14 }]}>
        <Keypad
          disabled={saving}
          onKey={(k) => {
            if (k !== 'bio') press(k as PinSetupKey);
          }}
        />
      </View>
    </View>
  );
}

/* ---------- 0G ---------- */
function DoneStage({
  count,
  bioOn,
  onOpen,
}: {
  count: number;
  bioOn: boolean;
  onOpen: () => void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const rows: [IconName, string, string][] = [
    ['list', L.kept, count.toLocaleString('en-IN')],
    ['finger', L.bioUnlock, bioOn ? L.bioOn : L.bioOff],
    ['shield', L.backup, L.unchanged],
  ];
  return (
    <View style={[styles.fill, { paddingTop: insets.top }]} testID="lock-done">
      <ScrollView contentContainerStyle={styles.doneBody}>
        <StepPills labels={L.steps} current={3} />
        <View style={[styles.doneIcon, { backgroundColor: t.c.incSoft }]}>
          <Icon name="checkCircle" size={48} color="inc" />
        </View>
        <View style={{ gap: 6, alignItems: 'center' }}>
          <AppText variant="title">{L.doneTitle}</AppText>
          <AppText color="sub" align="center">
            {L.doneBody}
          </AppText>
        </View>
        <Card style={styles.doneCard}>
          {rows.map(([icon, label, value], i) => (
            <View
              key={label}
              style={[styles.doneRow, i > 0 && { borderTopWidth: 1, borderTopColor: t.c.border }]}
            >
              <Icon name={icon} size={18} color="sub" />
              <AppText style={styles.flex1}>{label}</AppText>
              <AppText variant="caption" color="sub">
                {value}
              </AppText>
            </View>
          ))}
        </Card>
      </ScrollView>
      <View style={[styles.bottom, { paddingBottom: insets.bottom + 24 }]}>
        <Button label={L.open} icon="arrowR" iconAfter onPress={onOpen} testID="lock-open" />
      </View>
    </View>
  );
}

/* ---------- 0H ---------- */
function CantStage({
  onBack,
  onErase,
  onRestore,
}: {
  onBack: () => void;
  onErase: () => void;
  onRestore: () => void;
}) {
  const t = useTheme();
  const rows: {
    icon: IconName;
    title: string;
    sub: string;
    bg: 'brandSoft' | 'subtle' | 'expSoft';
    fg: 'link' | 'sub' | 'exp';
    onPress: () => void;
    danger?: boolean;
  }[] = [
    {
      icon: 'drive',
      title: L.restore,
      sub: L.restoreSub,
      bg: 'brandSoft',
      fg: 'link',
      onPress: onRestore,
    },
    {
      icon: 'keypad',
      title: L.tryAgain,
      sub: L.tryAgainSub,
      bg: 'subtle',
      fg: 'sub',
      onPress: onBack,
    },
    {
      icon: 'trash',
      title: L.erase,
      sub: L.eraseSub,
      bg: 'expSoft',
      fg: 'exp',
      onPress: onErase,
      danger: true,
    },
  ];
  return (
    <View style={styles.fill} testID="lock-cant">
      <LockHead height={150} title={L.cantTitle} emblem={44} />
      <ScrollView contentContainerStyle={styles.forgotBody}>
        <InfoBox icon="shieldAlert" bg="warnSoft" fg="warn">
          {L.cantBody}
        </InfoBox>
        {rows.map((r) => (
          <Pressable
            key={r.title}
            onPress={r.onPress}
            accessibilityRole="button"
            testID={r.danger ? 'lock-erase' : undefined}
          >
            <Card style={[styles.cantRow, r.danger && { borderColor: t.c.exp, borderWidth: 1 }]}>
              <Tile icon={r.icon} size={40} iconSize={20} bg={r.bg} fg={r.fg} radius={12} />
              <View style={styles.flex1}>
                <AppText weight="semibold" color={r.danger ? 'exp' : 'ink'}>
                  {r.title}
                </AppText>
                <AppText variant="caption" weight="regular" color="sub">
                  {r.sub}
                </AppText>
              </View>
              <Icon name="chevR" size={18} color="muted" />
            </Card>
          </Pressable>
        ))}
        <View style={[styles.row, { alignItems: 'flex-start' }]}>
          <Icon name="info" size={14} color="muted" />
          <AppText variant="caption" weight="regular" color="muted" style={styles.flex1}>
            {L.tip}
          </AppText>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex1: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: 'center' },
  promise: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  bioMid: { alignItems: 'center', gap: 14, paddingTop: 30, flex: 1 },
  bioCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottom: { gap: 8, paddingHorizontal: SCREEN_PAD },
  bottomPad: { paddingHorizontal: SCREEN_PAD },
  pinMid: { alignItems: 'center', gap: 18, paddingTop: 26, flex: 1 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  links: { flexDirection: 'row', gap: 8, marginTop: 8 },
  help: { paddingHorizontal: 30 },
  forgotBody: { gap: 16, padding: SCREEN_PAD, paddingTop: 22 },
  infoCard: { padding: 16, gap: 14 },
  infoRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  doneBody: { alignItems: 'center', gap: 18, paddingHorizontal: 24, paddingTop: 48 },
  doneIcon: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
  },
  doneCard: { paddingHorizontal: 16, paddingVertical: 4, alignSelf: 'stretch' },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  cantRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
});
