import * as LocalAuthentication from 'expo-local-authentication';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  PinSetupSheet,
  Segmented,
  Tile,
  Toggle,
  useToast,
} from '@/components';
import { ObScreen, ObSection } from '@/components/onboarding/ObScreen';
import { ThemeCard } from '@/components/onboarding/ThemeCard';
import { copy } from '@/copy';
import { useDb } from '@/db/DbProvider';
import { getSettings, setSetting } from '@/db/queries/settings';
import { backFromStep, goToStep, useOnboardingStep } from '@/navigation/onboardingNav';
import { hasPin, savePin } from '@/security/pinStore';
import { useUiStore } from '@/state/uiStore';
import type { ModeSetting } from '@/theme/tokens';
import { useTheme } from '@/theme';

const S = copy.onboarding.security;

/** 1B · Security and appearance. Theme and mode apply live; a PIN is required to continue. */
export default function Security() {
  useOnboardingStep(2);
  const t = useTheme();
  const { db } = useDb();
  const toast = useToast();
  const theme = useUiStore((s) => s.theme);
  const mode = useUiStore((s) => s.mode);
  const setTheme = useUiStore((s) => s.setTheme);
  const setMode = useUiStore((s) => s.setMode);

  const [bioAvailable, setBioAvailable] = useState(false);
  const [bioOn, setBioOn] = useState(() => getSettings(db).biometric_enabled);
  const [pinSet, setPinSet] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let live = true;
    void (async () => {
      const [hw, enrolled, pin] = await Promise.all([
        LocalAuthentication.hasHardwareAsync(),
        LocalAuthentication.isEnrolledAsync(),
        hasPin(),
      ]);
      if (!live) return;
      setBioAvailable(hw && enrolled);
      setPinSet(pin);
    })();
    return () => {
      live = false;
    };
  }, []);

  const toggleBio = async (next: boolean) => {
    if (next) {
      const r = await LocalAuthentication.authenticateAsync({
        promptMessage: S.bioPrompt,
        cancelLabel: S.bioCancel,
        disableDeviceFallback: true,
      });
      if (!r.success) return;
    }
    setBioOn(next);
    setSetting(db, 'biometric_enabled', next);
  };

  const onPin = useCallback(
    (pin: string) => {
      setSaving(true);
      savePin(pin)
        .then(() => {
          setPinSet(true);
          setSheet(false);
          toast.show(S.pinSaved);
        })
        .finally(() => setSaving(false));
    },
    [toast],
  );

  return (
    <ObScreen
      testID="ob-1b"
      step={2}
      onBack={() => backFromStep(2)}
      title={S.title}
      body={S.body}
      footer={
        <>
          {!pinSet ? (
            <AppText variant="caption" color="muted" align="center">
              {S.needPin}
            </AppText>
          ) : null}
          <Button
            testID="ob-next"
            label={copy.onboarding.continue}
            disabled={!pinSet}
            onPress={() => goToStep(3)}
          />
        </>
      }
    >
      <ObSection title={S.theme}>
        <View style={styles.themes}>
          <ThemeCard theme="ocean" on={theme === 'ocean'} onPress={() => setTheme('ocean')} />
          <ThemeCard
            theme="heritage"
            on={theme === 'heritage'}
            onPress={() => setTheme('heritage')}
          />
        </View>
        <View style={styles.modes}>
          <Segmented<ModeSetting>
            testID="mode"
            items={[
              { value: 'day', label: S.day, icon: 'sun' },
              { value: 'dark', label: S.dark, icon: 'moon' },
              { value: 'system', label: S.system, icon: 'phone' },
            ]}
            value={mode}
            onChange={setMode}
          />
        </View>
        <AppText variant="caption" color="muted">
          {S.changeLater}
        </AppText>
      </ObSection>

      <ObSection title={S.security}>
        <Card style={styles.card}>
          {bioAvailable ? (
            <>
              <View style={styles.row}>
                <Tile icon="finger" size={40} iconSize={20} bg="brandSoft" fg="link" radius={12} />
                <View style={styles.rowText}>
                  <AppText variant="bodyStrong">{S.bioTitle}</AppText>
                  <AppText variant="caption" color="sub">
                    {S.bioBody}
                  </AppText>
                </View>
                <Toggle
                  testID="bio-toggle"
                  value={bioOn}
                  onChange={(v) => void toggleBio(v)}
                  accessibilityLabel={S.bioTitle}
                />
              </View>
              <View style={[styles.divider, { backgroundColor: t.c.border }]} />
            </>
          ) : null}
          <View style={styles.row}>
            <Tile icon="keypad" size={40} iconSize={20} bg="subtle" fg="sub" radius={12} />
            <View style={styles.rowText}>
              <AppText variant="bodyStrong">{S.pinTitle}</AppText>
              <AppText variant="caption" color={pinSet ? 'inc' : 'sub'}>
                {pinSet ? S.pinSetBody : S.pinBody}
              </AppText>
            </View>
            <Button
              testID="set-pin"
              label={pinSet ? S.changePin : S.setPin}
              variant="secondary"
              onPress={() => setSheet(true)}
              style={styles.pinBtn}
            />
          </View>
        </Card>
      </ObSection>

      <PinSetupSheet
        open={sheet}
        saving={saving}
        onClose={() => {
          if (!saving) setSheet(false);
        }}
        onDone={onPin}
      />
    </ObScreen>
  );
}

const styles = StyleSheet.create({
  themes: { flexDirection: 'row', gap: 12, alignItems: 'stretch' },
  modes: { marginTop: 4 },
  card: { padding: 16, gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowText: { flex: 1, gap: 2 },
  divider: { height: 1 },
  pinBtn: { width: 'auto', height: 44, paddingHorizontal: 14 },
});
