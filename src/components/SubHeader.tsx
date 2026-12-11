import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { copy } from '@/copy';

import { AppText } from './AppText';
import { Icon } from './Icon';

/** `subHead` in the design: back chevron, title (20 px) and an optional action on the right. */
export function SubHeader({
  title,
  onBack,
  right,
  size = 20,
}: {
  title: string;
  onBack: () => void;
  right?: ReactNode;
  size?: number;
}) {
  return (
    <View style={styles.row}>
      <Pressable
        onPress={onBack}
        accessibilityRole="button"
        accessibilityLabel={copy.profile.back}
        style={styles.back}
        testID="sub-back"
      >
        <Icon name="chevL" size={24} />
      </Pressable>
      <AppText variant="title" style={[styles.title, { fontSize: size }]} numberOfLines={1}>
        {title}
      </AppText>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 52, marginLeft: -10 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1 },
});
