import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { PermissionsAndroid, Platform, Pressable, StyleSheet, View } from 'react-native';

import {
  AppText,
  Badge,
  Button,
  Card,
  Icon,
  InfoBox,
  Sheet,
  Tile,
  Toggle,
  useToast,
} from '@/components';
import { ObScreen } from '@/components/onboarding/ObScreen';
import { copy } from '@/copy';
import { useDb } from '@/db/DbProvider';
import { finishOnboarding } from '@/db/queries/onboarding';
import { getSettings, setSetting } from '@/db/queries/settings';
import { formatDateTimeIST } from '@/domain/dates';
import { backFromStep, useOnboardingStep } from '@/navigation/onboardingNav';
import { useLockStore } from '@/state/lockStore';
import { useTheme } from '@/theme';

const T = copy.onboarding.tracking;

/** Asks for READ_SMS + RECEIVE_SMS. Only true when both are granted. */
async function requestSms(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    const r = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.READ_SMS,
      PermissionsAndroid.PERMISSIONS.RECEIVE_SMS,
    ]);
    return (
      r[PermissionsAndroid.PERMISSIONS.READ_SMS] === PermissionsAndroid.RESULTS.GRANTED &&
      r[PermissionsAndroid.PERMISSIONS.RECEIVE_SMS] === PermissionsAndroid.RESULTS.GRANTED
    );
  } catch {
    return false;
  }
}

/** 1D · Permissions: two equal paths, Auto-SMS or manual only. Both finish onboarding. */
export default function Tracking() {
  useOnboardingStep(4);
  const t = useTheme();
  const { db } = useDb();
  const toast = useToast();
  const [now, setNow] = useState(() => Date.now());
  const [upi, setUpi] = useState(() => getSettings(db).upi_tagging);
  const [how, setHow] = useState(false);
  const [busy, setBusy] = useState(false);

  // Keep "(now)" honest while the page is open.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);

  const finish = (smsEnabled: boolean, message: string) => {
    finishOnboarding(db, { smsEnabled });
    if (router.canDismiss()) router.dismissAll();
    // The PIN was just set in 1B: open the app without asking for it again.
    useLockStore.getState().unlock();
    router.replace('/home');
    toast.show(message);
  };

  const allow = async () => {
    setBusy(true);
    const granted = await requestSms();
    setBusy(false);
    finish(granted, granted ? T.started : T.denied);
  };

  return (
    <ObScreen
      testID="ob-1d"
      step={4}
      onBack={() => backFromStep(4)}
      title={T.title}
      body={T.body}
      footer={
        <>
          <Button
            testID="ob-allow"
            label={T.allow}
            icon="msg"
            loading={busy}
            onPress={() => void allow()}
          />
          <Button
            testID="ob-skip"
            label={T.skip}
            icon="pencil"
            variant="secondary"
            disabled={busy}
            onPress={() => finish(false, T.manual)}
          />
          <AppText variant="caption" color="muted" align="center">
            {T.later}
          </AppText>
        </>
      }
    >
      <Card style={[styles.card, { borderColor: t.c.brand, borderWidth: 1.5 }]}>
        <Tile icon="msg" size={40} iconSize={20} bg="brandSoft" fg="link" radius={12} />
        <View style={styles.text}>
          <View style={styles.titleRow}>
            <AppText variant="bodyStrong" weight="semibold">
              {T.smsTitle}
            </AppText>
            <Badge label={T.smsBadge} tone="inc" />
          </View>
          <AppText color="sub">{T.smsBody}</AppText>
          <View style={styles.note}>
            <Icon name="lock" size={16} color="muted" />
            <AppText variant="caption" color="muted">
              {T.smsNeeds}
            </AppText>
          </View>
        </View>
      </Card>

      <Card style={styles.card}>
        <Tile icon="phone" size={40} iconSize={20} bg="subtle" fg="sub" radius={12} />
        <View style={styles.text}>
          <View style={styles.titleRow}>
            <AppText variant="bodyStrong" weight="semibold">
              {T.upiTitle}
            </AppText>
            <Badge label={T.upiBadge} tone="neutral" />
          </View>
          <AppText color="sub">{T.upiBody}</AppText>
          <Pressable
            testID="upi-how"
            onPress={() => setHow(true)}
            accessibilityRole="link"
            style={[styles.note, styles.noteTop]}
          >
            <Icon name="info" size={16} color="link" />
            <AppText variant="caption" color="link" style={styles.flex}>
              {T.upiHow}
            </AppText>
          </Pressable>
        </View>
        <Toggle
          testID="upi-toggle"
          value={upi}
          onChange={(v) => {
            setUpi(v);
            setSetting(db, 'upi_tagging', v);
          }}
          accessibilityLabel={T.upiTitle}
        />
      </Card>

      <InfoBox icon="calCheck" testID="activation-note">
        <AppText>
          <AppText weight="semibold">{T.startsFrom(formatDateTimeIST(now))}</AppText>
          {T.olderIgnored}
        </AppText>
      </InfoBox>

      <Sheet open={how} onClose={() => setHow(false)}>
        <AppText variant="section">{T.howTitle}</AppText>
        <View style={styles.steps}>
          {T.howSteps.map((s, i) => (
            <View key={s} style={styles.step}>
              <View style={[styles.num, { backgroundColor: t.c.brandSoft }]}>
                <AppText variant="caption" weight="bold" color="link">
                  {String(i + 1)}
                </AppText>
              </View>
              <AppText style={styles.flex}>{s}</AppText>
            </View>
          ))}
        </View>
        <AppText variant="caption" color="sub">
          {T.howNote}
        </AppText>
        <Button label={T.gotIt} onPress={() => setHow(false)} />
      </Sheet>
    </ObScreen>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', padding: 16, gap: 12, alignItems: 'flex-start' },
  text: { flex: 1, gap: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  note: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  noteTop: { alignItems: 'flex-start' },
  flex: { flex: 1 },
  steps: { gap: 12 },
  step: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  num: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
