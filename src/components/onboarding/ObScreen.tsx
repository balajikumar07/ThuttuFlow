import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { copy } from '@/copy';
import { ONBOARDING_STEPS } from '@/db/settingsKeys';
import { SCREEN_PAD, useTheme } from '@/theme';

import { AppText } from '../AppText';
import { Icon } from '../Icon';

export interface ObScreenProps {
  step: number;
  onBack?: () => void;
  title: string;
  body: string;
  /** Content above the title (1A hero). */
  lead?: ReactNode;
  children?: ReactNode;
  footer: ReactNode;
  testID?: string;
}

/**
 * Onboarding page frame: header (back, 4-part progress, "n of 4"), title block, scrolling body,
 * and a footer that stays at the bottom on the canvas colour.
 */
export function ObScreen({
  step,
  onBack,
  title,
  body,
  lead,
  children,
  footer,
  testID,
}: ObScreenProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      testID={testID}
      behavior="padding"
      style={[styles.root, { backgroundColor: t.c.canvas, paddingTop: insets.top }]}
    >
      <View style={styles.head}>
        {onBack ? (
          <Pressable
            testID="ob-back"
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel={copy.onboarding.back}
            style={styles.back}
            hitSlop={4}
          >
            <Icon name="chevL" size={24} />
          </Pressable>
        ) : (
          <View style={styles.back} />
        )}
        <View
          style={styles.bar}
          accessible
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 1, max: ONBOARDING_STEPS, now: step }}
        >
          {Array.from({ length: ONBOARDING_STEPS }, (_, i) => (
            <View
              key={i}
              style={[styles.seg, { backgroundColor: i < step ? t.c.brand : t.c.strong }]}
            />
          ))}
        </View>
        <AppText variant="caption" color="sub">
          {copy.onboarding.stepOf(step, ONBOARDING_STEPS)}
        </AppText>
      </View>

      <ScrollView
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {lead}
        <View style={styles.titleBlock}>
          <AppText variant="title" accessibilityRole="header">
            {title}
          </AppText>
          <AppText color="sub">{body}</AppText>
        </View>
        {children}
      </ScrollView>

      <View
        style={[
          styles.footer,
          { backgroundColor: t.c.canvas, paddingBottom: Math.max(insets.bottom, 12) + 12 },
        ]}
      >
        {footer}
      </View>
    </KeyboardAvoidingView>
  );
}

/** `.t-sec` section label inside onboarding pages. */
export function ObSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <AppText variant="section">{title}</AppText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  head: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 8,
    paddingRight: SCREEN_PAD,
  },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  bar: { flex: 1, flexDirection: 'row', gap: 4 },
  seg: { flex: 1, height: 4, borderRadius: 2 },
  body: { paddingHorizontal: SCREEN_PAD, paddingTop: 8, paddingBottom: 24, gap: 24 },
  titleBlock: { gap: 8 },
  footer: { paddingHorizontal: SCREEN_PAD, paddingTop: 12, gap: 8 },
  section: { gap: 12 },
});
