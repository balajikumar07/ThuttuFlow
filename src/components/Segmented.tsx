import { Pressable, StyleSheet, View } from 'react-native';

import { RADIUS, shadowStyle, useTheme } from '@/theme';

import { AppText } from './AppText';

export interface SegmentedProps<T extends string> {
  items: readonly { value: T; label: string }[];
  value: T;
  onChange?: (value: T) => void;
  testID?: string;
}

/** `.seg2`: subtle pill track, selected item is a raised surface pill. */
export function Segmented<T extends string>({ items, value, onChange, testID }: SegmentedProps<T>) {
  const t = useTheme();
  return (
    <View
      testID={testID}
      accessibilityRole="tablist"
      style={[styles.track, { backgroundColor: t.c.subtle }]}
    >
      {items.map((it) => {
        const on = it.value === value;
        return (
          <Pressable
            key={it.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange?.(it.value)}
            style={[
              styles.item,
              on && [
                { backgroundColor: t.c.surface, borderColor: t.c.border, borderWidth: 1 },
                shadowStyle(t.c.shadow),
              ],
            ]}
          >
            <AppText variant="caption" color={on ? 'ink' : 'sub'}>
              {it.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderRadius: RADIUS.pill, padding: 4, gap: 4 },
  item: {
    flex: 1,
    height: 36,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
