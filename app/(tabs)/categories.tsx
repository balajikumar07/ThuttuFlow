/**
 * 7J Categories manager: Expense / Extra money, reorder with arrows (no drag in Expo Go),
 * tap a row to edit (7K), New adds one. Archived categories keep their history.
 */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Card, Icon, Segmented, Tile } from '@/components';
import { isIconName } from '@/components/iconNames';
import { CategorySheet } from '@/components/profile/CategorySheet';
import { AddPill } from '@/components/profile/parts';
import { SubHeader } from '@/components/SubHeader';
import { copy } from '@/copy';
import { useDb } from '@/db/DbProvider';
import {
  archivedCategoryCount,
  listManagedCategories,
  moveCategory,
  type CategoryRow,
} from '@/db/queries/profile';
import { useDataStore } from '@/state/dataStore';
import { SCREEN_PAD, slotColor, useTheme, withAlpha } from '@/theme';

const S = copy.profile.catsScr;
type Kind = 'expense' | 'extra';

export default function Categories() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { db } = useDb();
  const version = useDataStore((s) => s.version);
  const bump = useDataStore((s) => s.bump);
  const [kind, setKind] = useState<Kind>('expense');
  const [sheet, setSheet] = useState<{ editing: CategoryRow | null } | null>(null);
  const data = useMemo(() => {
    void version;
    return {
      expense: listManagedCategories(db, 'expense'),
      extra: listManagedCategories(db, 'extra'),
      archived: archivedCategoryCount(db, kind),
    };
  }, [db, version, kind]);
  const list = data[kind];
  const tabs = S.tabs(data.expense.length, data.extra.length);

  const move = (id: number, dir: -1 | 1) => {
    moveCategory(db, id, dir);
    bump();
  };

  return (
    <View style={[styles.root, { backgroundColor: t.c.canvas, paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={styles.scroll} testID="categories">
        <SubHeader
          title={S.title}
          onBack={() => router.back()}
          right={<AddPill label={S.new} onPress={() => setSheet({ editing: null })} testID="cats-new" />}
        />
        <Segmented
          items={[
            { value: 'expense', label: tabs.expense },
            { value: 'extra', label: tabs.extra },
          ]}
          value={kind}
          onChange={setKind}
          testID="cats-kind"
        />
        <AppText variant="caption" weight="regular" color="muted" style={styles.hint}>
          {S.hint}
        </AppText>
        <Card style={styles.list}>
          {list.map((c, i) => {
            const col = slotColor(t.chart, c.colorSlot);
            return (
              <View
                key={c.id}
                style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: t.c.border }]}
              >
                <View style={styles.arrows}>
                  <Pressable
                    onPress={() => move(c.id, -1)}
                    disabled={i === 0}
                    accessibilityRole="button"
                    accessibilityLabel={S.up(c.name)}
                    hitSlop={6}
                    style={{ opacity: i === 0 ? 0.3 : 1 }}
                    testID={`cat-up-${c.id}`}
                  >
                    <Icon name="up" size={16} color="muted" />
                  </Pressable>
                  <Pressable
                    onPress={() => move(c.id, 1)}
                    disabled={i === list.length - 1}
                    accessibilityRole="button"
                    accessibilityLabel={S.down(c.name)}
                    hitSlop={6}
                    style={{ opacity: i === list.length - 1 ? 0.3 : 1 }}
                    testID={`cat-down-${c.id}`}
                  >
                    <Icon name="down" size={16} color="muted" />
                  </Pressable>
                </View>
                <Pressable
                  onPress={() => setSheet({ editing: c })}
                  accessibilityRole="button"
                  style={styles.main}
                  testID={`cat-${c.id}`}
                >
                  <Tile
                    icon={isIconName(c.icon) ? c.icon : 'more'}
                    size={36}
                    iconSize={18}
                    radius={10}
                    bg={{ raw: withAlpha(col, 0.13) }}
                    fg={{ raw: col }}
                  />
                  <View style={styles.flex1}>
                    <AppText weight="semibold" numberOfLines={1}>
                      {c.name}
                    </AppText>
                    <AppText variant="caption" weight="regular" color="sub">
                      {S.sub(c.isDefault, c.uses)}
                    </AppText>
                  </View>
                  <Icon name="chevR" size={18} color="muted" />
                </Pressable>
              </View>
            );
          })}
        </Card>
        <AppText variant="caption" weight="regular" color="muted" align="center">
          {S.archived(data.archived)}
        </AppText>
      </ScrollView>
      <CategorySheet
        open={sheet !== null}
        editing={sheet?.editing ?? null}
        kind={kind}
        onClose={() => setSheet(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: SCREEN_PAD, paddingBottom: 40, gap: 14 },
  hint: { paddingHorizontal: 4 },
  list: { paddingHorizontal: 12, paddingVertical: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  arrows: { gap: 4 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex1: { flex: 1, minWidth: 0, gap: 1 },
});
