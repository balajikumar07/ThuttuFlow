import { useEffect } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { RADIUS, useTheme } from '@/theme';

export interface ToggleProps {
  value: boolean;
  onChange?: (value: boolean) => void;
  accessibilityLabel: string;
  disabled?: boolean;
  testID?: string;
}

const TRAVEL = 48 - 22 - 6;

/** `.toggle`: 48×28 switch. On = brand track, onBrand knob; off = subtle track, muted knob. */
export function Toggle({ value, onChange, accessibilityLabel, disabled, testID }: ToggleProps) {
  const t = useTheme();
  const x = useSharedValue(value ? TRAVEL : 0);
  useEffect(() => {
    x.value = withTiming(value ? TRAVEL : 0, { duration: 160 });
  }, [value, x]);
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      hitSlop={8}
      disabled={!!disabled}
      onPress={() => onChange?.(!value)}
      style={[
        styles.track,
        value
          ? { backgroundColor: t.c.brand, borderColor: t.c.brand }
          : { backgroundColor: t.c.subtle, borderColor: t.c.strong },
        disabled && { opacity: 0.5 },
      ]}
    >
      <Animated.View
        style={[styles.knob, { backgroundColor: value ? t.c.onBrand : t.c.muted }, knob]}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: {
    width: 48,
    height: 28,
    borderRadius: RADIUS.pill,
    padding: 2,
    borderWidth: 1,
    justifyContent: 'center',
  },
  knob: { width: 22, height: 22, borderRadius: 11 },
});
