import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { copy } from '@/copy';
import { SCREEN_PAD, useTheme } from '@/theme';

import { AppText } from '../AppText';
import type { IconName } from '../iconNames';
import { Tile } from '../Tile';

/** Borrowed (Screen 5) and Accounts (Screen 6) until they are built. New UI, needs review. */
export function TabPlaceholder({ title, icon }: { title: string; icon: IconName }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.root, { backgroundColor: t.c.canvas, paddingTop: insets.top + 4 }]}>
      <AppText variant="title">{title}</AppText>
      <View style={styles.body}>
        <Tile icon={icon} size={64} iconSize={28} bg="subtle" fg="muted" />
        <AppText color="sub" align="center">
          {copy.tabs.soon}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: SCREEN_PAD },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingBottom: 120 },
});
