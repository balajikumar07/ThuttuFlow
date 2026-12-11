import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { copy } from '@/copy';
import { FAB_SHADOW, navShadow, useTheme } from '@/theme';

import { AppText } from './AppText';
import { Icon } from './Icon';
import type { IconName } from './iconNames';

export type TabKey = 'home' | 'ledger' | 'borrowed' | 'accounts';

const TABS: readonly { key: TabKey; icon: IconName; label: string }[] = [
  { key: 'home', icon: 'home', label: copy.nav.home },
  { key: 'ledger', icon: 'list', label: copy.nav.ledger },
  { key: 'borrowed', icon: 'hour', label: copy.nav.borrowed },
  { key: 'accounts', icon: 'card', label: copy.nav.accounts },
];

export interface TabBarProps {
  /** null: no tab highlighted (Profile). */
  active: TabKey | null;
  onTab?: (key: TabKey) => void;
  onAdd?: () => void;
  /** Gallery only: draw in place instead of pinned to the bottom. */
  inline?: boolean;
}

/** `.nav` + `.fab`: 4 tabs with a raised centre + (Add entry). Profile opens from the Home avatar. */
export function TabBar({ active, onTab, onAdd, inline }: TabBarProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const bottom = inline ? 20 : Math.max(insets.bottom, 20);

  const tab = (it: (typeof TABS)[number]) => {
    const on = it.key === active;
    const color = on ? 'link' : 'sub';
    return (
      <Pressable
        key={it.key}
        testID={`tab-${it.key}`}
        onPress={() => onTab?.(it.key)}
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        accessibilityLabel={it.label}
        style={styles.tab}
      >
        <Icon name={it.icon} size={24} color={color} />
        <AppText variant="micro" color={color} weight="medium" style={styles.label}>
          {it.label}
        </AppText>
      </Pressable>
    );
  };

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        inline ? null : styles.pinned,
        {
          paddingBottom: bottom,
          backgroundColor: t.c.surface,
          boxShadow: `0 -1px 0 ${t.c.border}, ${navShadow(t.c.navSh)}`,
        },
      ]}
    >
      {tab(TABS[0]!)}
      {tab(TABS[1]!)}
      <Pressable
        testID="tab-add"
        onPress={onAdd}
        accessibilityRole="button"
        accessibilityLabel={copy.nav.add}
        style={[
          styles.fab,
          { backgroundColor: t.c.brand, borderColor: t.c.canvas, boxShadow: FAB_SHADOW },
        ]}
      >
        <Icon name="plus" size={26} color="onBrand" />
      </Pressable>
      {tab(TABS[2]!)}
      {tab(TABS[3]!)}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-start',
    paddingTop: 14,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
  },
  pinned: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  tab: { width: 62, alignItems: 'center', gap: 4, minHeight: 44 },
  label: { fontSize: 11, letterSpacing: 0 },
  fab: {
    width: 62,
    height: 62,
    borderRadius: 31,
    borderWidth: 5,
    marginTop: -34,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
