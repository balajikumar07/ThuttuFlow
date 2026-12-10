import { Pressable, StyleSheet, View } from 'react-native';

import { copy } from '@/copy';
import type { AmountKey } from '@/domain/money';
import { RADIUS, useTheme } from '@/theme';

import { AppText } from './AppText';
import { Icon } from './Icon';

const ROWS: readonly (readonly AmountKey[])[] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['.', '0', 'del'],
];

/**
 * `.ak`: the Add-entry amount keypad (46-high subtle keys, gap 6).
 * It only reports keys; the draft logic is `applyAmountKey` in src/domain/money.ts.
 */
export function AmountKeypad({ onKey }: { onKey: (key: AmountKey) => void }) {
  const t = useTheme();
  return (
    <View style={styles.grid}>
      {ROWS.map((row, i) => (
        <View key={i} style={styles.row}>
          {row.map((k) => (
            <Pressable
              key={k}
              testID={`ak-${k}`}
              onPress={() => onKey(k)}
              accessibilityRole="button"
              accessibilityLabel={k === 'del' ? copy.keypad.delete : k}
              style={({ pressed }) => [
                styles.key,
                { backgroundColor: t.c.subtle },
                pressed && { transform: [{ scale: 0.96 }] },
              ]}
            >
              {k === 'del' ? (
                <Icon name="del" size={24} />
              ) : (
                <AppText variant="title" weight="semibold" style={styles.digit}>
                  {k}
                </AppText>
              )}
            </Pressable>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { gap: 6 },
  row: { flexDirection: 'row', gap: 6 },
  key: {
    flex: 1,
    height: 46,
    borderRadius: RADIUS.input,
    alignItems: 'center',
    justifyContent: 'center',
  },
  digit: { fontSize: 22 },
});
