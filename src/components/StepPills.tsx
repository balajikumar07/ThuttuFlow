import { StyleSheet, View } from 'react-native';

import type { ColorToken } from '@/theme/tokens';
import { RADIUS, useTheme } from '@/theme';

import { AppText } from './AppText';
import { Icon } from './Icon';

/** `steps()` in the design: done = green with a tick, current = brand, later = muted. */
export function StepPills({ labels, current }: { labels: readonly string[]; current: number }) {
  const t = useTheme();
  return (
    <View style={styles.row}>
      {labels.map((l, i) => {
        const [bg, fg]: [ColorToken, ColorToken] =
          i < current
            ? ['incSoft', 'inc']
            : i === current
              ? ['brandSoft', 'link']
              : ['subtle', 'muted'];
        return (
          <View
            key={l}
            style={[styles.pill, { backgroundColor: t.c[bg] }]}
            accessibilityState={{ selected: i === current }}
          >
            {i < current ? (
              <Icon name="check" size={12} color={fg} />
            ) : (
              <AppText variant="caption" weight="bold" color={fg}>
                {String(i + 1)}
              </AppText>
            )}
            <AppText variant="caption" color={fg}>
              {l}
            </AppText>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6, justifyContent: 'center' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 26,
    paddingHorizontal: 10,
    borderRadius: RADIUS.pill,
  },
});
