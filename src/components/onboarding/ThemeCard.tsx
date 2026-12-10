import { Pressable, StyleSheet, View } from 'react-native';

import { copy } from '@/copy';
import type { ThemeName } from '@/theme/tokens';
import { ON_PATTERN, RADIUS, THEME_SWATCHES, useTheme } from '@/theme';

import { AppText } from '../AppText';
import { Icon } from '../Icon';
import { Pattern } from '../Patterns';

const S = copy.onboarding.security;

/** 1B theme card: hero preview of that theme, radio, name and three swatches. */
export function ThemeCard({
  theme,
  on,
  onPress,
}: {
  theme: ThemeName;
  on: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  const name = theme === 'ocean' ? S.ocean : S.heritage;
  return (
    <Pressable
      testID={`theme-${theme}`}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={name}
      style={[
        styles.card,
        {
          backgroundColor: t.c.surface,
          borderColor: on ? t.c.brand : t.c.border,
          borderWidth: on ? 2 : 1,
          // keep the content still when the border thickens
          padding: on ? 7 : 8,
          paddingBottom: on ? 11 : 12,
        },
      ]}
    >
      <View style={styles.preview}>
        <Pattern kind="hero" theme={theme} />
        <View style={styles.previewText}>
          <AppText style={[styles.small, { color: ON_PATTERN.ink }]}>{S.sampleLabel}</AppText>
          <AppText weight="bold" style={[styles.big, { color: ON_PATTERN.ink }]}>
            {S.sampleAmount}
          </AppText>
        </View>
      </View>
      <View style={styles.row}>
        {on ? (
          <View style={[styles.radio, { backgroundColor: t.c.brand }]}>
            <Icon name="check" size={12} color="onBrand" />
          </View>
        ) : (
          <View style={[styles.radio, { borderWidth: 1.5, borderColor: t.c.strong }]} />
        )}
        <AppText variant="bodyStrong" weight="semibold">
          {name}
        </AppText>
        <View style={styles.swatches}>
          {THEME_SWATCHES[theme].map((c) => (
            <View key={c} style={[styles.swatch, { backgroundColor: c }]} />
          ))}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, borderRadius: RADIUS.card, gap: 10 },
  preview: { height: 96, borderRadius: 12, overflow: 'hidden' },
  previewText: { padding: 10 },
  small: { fontSize: 10, lineHeight: 13, opacity: 0.8 },
  big: { fontSize: 16, lineHeight: 21 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatches: { flexDirection: 'row', gap: 3, marginLeft: 'auto' },
  swatch: { width: 10, height: 10, borderRadius: 5 },
});
