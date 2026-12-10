import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { copy } from '@/copy';
import { RADIUS, shadowStyle, useTheme } from '@/theme';

import { AppText } from './AppText';
import { Icon } from './Icon';

export type PinKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'del' | 'bio';

export interface KeypadProps {
  onKey: (key: PinKey) => void;
  /** Show the fingerprint key bottom-left (only when biometrics are enrolled). */
  biometric?: boolean;
  disabled?: boolean;
}

const ROWS: readonly (readonly PinKey[])[] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
];

/** `.kp`: PIN keypad. 3 columns, 56-high raised keys, gap 12. Dimmed when disabled (lockout). */
export function Keypad({ onKey, biometric, disabled }: KeypadProps) {
  const t = useTheme();
  const key = (k: PinKey) => (
    <Pressable
      key={k}
      testID={`pin-${k}`}
      disabled={disabled}
      onPress={() => onKey(k)}
      accessibilityRole="button"
      accessibilityLabel={k}
      style={({ pressed }) => [
        styles.key,
        { backgroundColor: t.c.surface, borderColor: t.c.border, borderWidth: 1 },
        shadowStyle(t.c.shadow),
        pressed && { transform: [{ scale: 0.96 }] },
      ]}
    >
      <AppText variant="title" weight="semibold" style={styles.digit}>
        {k}
      </AppText>
    </Pressable>
  );
  const plain = (k: 'del' | 'bio') => (
    <Pressable
      key={k}
      testID={`pin-${k}`}
      disabled={disabled}
      onPress={() => onKey(k)}
      accessibilityRole="button"
      accessibilityLabel={k === 'del' ? copy.keypad.delete : copy.keypad.biometric}
      style={({ pressed }) => [styles.key, pressed && { transform: [{ scale: 0.96 }] }]}
    >
      <Icon name={k === 'del' ? 'del' : 'finger'} size={24} color={k === 'del' ? 'ink' : 'link'} />
    </Pressable>
  );
  return (
    <View style={[styles.grid, disabled && { opacity: 0.4 }]}>
      {ROWS.map((row, i) => (
        <View key={i} style={styles.row}>
          {row.map(key)}
        </View>
      ))}
      <View style={styles.row}>
        {biometric ? plain('bio') : <View style={styles.key} />}
        {key('0')}
        {plain('del')}
      </View>
    </View>
  );
}

export interface PinDotsProps {
  length?: number;
  filled: number;
  error?: boolean;
  /** Change this number to replay the shake (wrong PIN). */
  shakeKey?: number;
}

/** `.dots`: 4 × 14 px dots. Filled = brand, error = exp. Shakes ±8 px twice on a new shakeKey. */
export function PinDots({ length = 4, filled, error, shakeKey = 0 }: PinDotsProps) {
  const t = useTheme();
  const x = useSharedValue(0);
  useEffect(() => {
    if (!shakeKey) return;
    x.value = withRepeat(
      withSequence(
        withTiming(-8, { duration: 80 }),
        withTiming(8, { duration: 160 }),
        withTiming(0, { duration: 80 }),
      ),
      2,
    );
  }, [shakeKey, x]);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <Animated.View
      style={[styles.dots, anim]}
      accessible
      accessibilityLabel={`${filled} of ${length}`}
    >
      {Array.from({ length }, (_, i) => {
        const on = i < filled;
        const color = error ? t.c.exp : on ? t.c.brand : undefined;
        return (
          <View
            key={i}
            style={[
              styles.dot,
              {
                borderColor: color ?? t.c.muted,
                backgroundColor: error || on ? color : 'transparent',
              },
            ]}
          />
        );
      })}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  grid: { gap: 12 },
  row: { flexDirection: 'row', gap: 12 },
  key: {
    flex: 1,
    height: 56,
    borderRadius: RADIUS.button,
    borderWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  digit: { fontSize: 22 },
  dots: { flexDirection: 'row', gap: 16, justifyContent: 'center' },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5 },
});
