/**
 * Small Profile / settings building blocks from the design: `grp()` groups, `row()` setting
 * rows, the `addPill()` button and the sheet title row.
 */
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { copy } from '@/copy';
import { RADIUS, useTheme } from '@/theme';

import { AppText } from '../AppText';
import { Card } from '../Card';
import { Icon } from '../Icon';
import type { IconName } from '../iconNames';
import { Tile } from '../Tile';

export function SettingGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <AppText variant="micro" color="sub" style={styles.groupTitle}>
        {title.toUpperCase()}
      </AppText>
      <Card style={styles.groupCard}>{children}</Card>
    </View>
  );
}

export function SettingRow({
  icon,
  label,
  sub,
  right,
  onPress,
  danger,
  first,
  testID,
}: {
  icon: IconName;
  label: string;
  sub?: string;
  right?: ReactNode;
  onPress?: () => void;
  danger?: boolean;
  first?: boolean;
  testID?: string;
}) {
  const t = useTheme();
  const body = (
    <View
      style={[styles.row, !first && { borderTopWidth: 1, borderTopColor: t.c.border }]}
      testID={onPress ? undefined : testID}
    >
      <Tile
        icon={icon}
        size={36}
        iconSize={18}
        bg={danger ? 'expSoft' : 'subtle'}
        fg={danger ? 'exp' : 'ink'}
        radius={10}
      />
      <View style={styles.text}>
        <AppText weight="semibold" color={danger ? 'exp' : 'ink'}>
          {label}
        </AppText>
        {sub ? (
          <AppText variant="caption" weight="regular" color="sub">
            {sub}
          </AppText>
        ) : null}
      </View>
      {right}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
    >
      {body}
    </Pressable>
  );
}

/** Right side of a row that opens something: optional value + chevron. */
export function Chevron({ value }: { value?: string }) {
  return (
    <View style={styles.chev}>
      {value ? (
        <AppText variant="caption" color="sub">
          {value}
        </AppText>
      ) : null}
      <Icon name="chevR" size={18} color="muted" />
    </View>
  );
}

export function AddPill({
  label,
  onPress,
  testID,
}: {
  label: string;
  onPress: () => void;
  testID?: string;
}) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={[styles.pill, { backgroundColor: t.c.brand }]}
      testID={testID}
    >
      <Icon name="plus" size={18} color="onBrand" />
      <AppText variant="caption" weight="semibold" color="onBrand" style={{ fontSize: 13 }}>
        {label}
      </AppText>
    </Pressable>
  );
}

export function SheetTitle({
  title,
  sub,
  onClose,
}: {
  title: string;
  sub?: string;
  onClose: () => void;
}) {
  return (
    <View style={styles.sheetTitle}>
      <View style={styles.text}>
        <AppText variant="section">{title}</AppText>
        {sub ? (
          <AppText variant="caption" color="sub">
            {sub}
          </AppText>
        ) : null}
      </View>
      <Pressable
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={copy.add.close}
        style={styles.close}
      >
        <Icon name="x" size={22} color="sub" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  groupTitle: { letterSpacing: 1, paddingHorizontal: 4 },
  groupCard: { paddingHorizontal: 16, paddingVertical: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  text: { flex: 1, minWidth: 0, gap: 2 },
  chev: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  pill: {
    height: 40,
    paddingLeft: 10,
    paddingRight: 14,
    gap: 4,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.pill,
  },
  sheetTitle: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  close: {
    width: 44,
    height: 44,
    marginTop: -8,
    marginRight: -10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
