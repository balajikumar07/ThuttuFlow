import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ON_PATTERN, useTheme } from '@/theme';

import { AppText } from '../AppText';
import { Icon } from '../Icon';
import { Pattern } from '../Patterns';

/** `glassEmblem(s)`: frosted rounded square with the shield. */
export function GlassEmblem({ size }: { size: number }) {
  return (
    <View
      style={[
        styles.emblem,
        {
          width: size,
          height: size,
          borderRadius: size * 0.28,
          backgroundColor: ON_PATTERN.glassBg,
          borderColor: ON_PATTERN.glassBorder,
        },
      ]}
    >
      <Icon name="shield" size={Math.round(size / 2)} color={{ raw: ON_PATTERN.ink }} />
    </View>
  );
}

export interface LockHeadProps {
  height: number;
  title: string;
  sub?: string;
  emblem?: number;
  children?: React.ReactNode;
}

/** `lockHead(h, title, sub, em)`: the theme's lock pattern with the emblem and a title. */
export function LockHead({ height, title, sub, emblem = 54, children }: LockHeadProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[styles.head, { height: height + insets.top, backgroundColor: t.c.brand }]}
      testID="lock-head"
    >
      <Pattern kind="lock" />
      <View style={[styles.inner, { paddingTop: insets.top + 16 }]}>
        <GlassEmblem size={emblem} />
        <AppText variant="section" style={[styles.title, { color: ON_PATTERN.ink }]}>
          {title}
        </AppText>
        {sub ? (
          <AppText
            variant="caption"
            weight="regular"
            align="center"
            style={[styles.sub, { color: ON_PATTERN.ink }]}
          >
            {sub}
          </AppText>
        ) : null}
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  head: {
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    overflow: 'hidden',
  },
  inner: { alignItems: 'center', gap: 10, paddingHorizontal: 24 },
  emblem: { alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  title: { fontSize: 18, lineHeight: 24 },
  sub: { opacity: 0.85, maxWidth: 290 },
});
