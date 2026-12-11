/**
 * 7K New / edit category: preview, Expense / Extra money, name, icon grid, theme colour slots.
 * Archive hides it from pickers; past transactions keep it.
 */
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { isIconName, type IconName } from '@/components/iconNames';
import { Input } from '@/components/Input';
import { Segmented } from '@/components/Segmented';
import { Sheet } from '@/components/Sheet';
import { Tile } from '@/components/Tile';
import { useToast } from '@/components/Toast';
import { copy } from '@/copy';
import { useDb } from '@/db/DbProvider';
import {
  archiveCategory,
  CATEGORY_NAME_MAX,
  saveCategory,
  type CategoryRow,
} from '@/db/queries/profile';
import { nowMs } from '@/domain/dates';
import { useDataStore } from '@/state/dataStore';
import { slotColor, useTheme, withAlpha } from '@/theme';

import { SheetTitle } from './parts';

const C = copy.profile.catSheet;

export const CATEGORY_ICONS: readonly IconName[] = [
  'food', 'cart', 'fuel', 'car', 'shop', 'bolt',
  'heart', 'film', 'gift', 'home', 'coffee', 'dumbbell',
  'plane', 'user', 'briefcase', 'spark', 'percent', 'more',
];

type Kind = 'expense' | 'extra';

export interface CategorySheetProps {
  open: boolean;
  /** null = new category. */
  editing: CategoryRow | null;
  kind: Kind;
  onClose: () => void;
}

export function CategorySheet({ open, editing, kind, onClose }: CategorySheetProps) {
  return (
    <Sheet open={open} onClose={onClose} snapPoints={['88%']} testID="cat-sheet">
      {open ? (
        <CategoryBody key={editing?.id ?? 'new'} editing={editing} kind={kind} onClose={onClose} />
      ) : null}
    </Sheet>
  );
}

export function CategoryBody({
  editing,
  kind: kind0,
  onClose,
}: {
  editing: CategoryRow | null;
  kind: Kind;
  onClose: () => void;
}) {
  const t = useTheme();
  const { db } = useDb();
  const toast = useToast();
  const bump = useDataStore((s) => s.bump);
  const [kind, setKind] = useState<Kind>(editing?.kind ?? kind0);
  const [name, setName] = useState(editing?.name ?? '');
  const [icon, setIcon] = useState<IconName>(
    editing && isIconName(editing.icon) ? editing.icon : 'more',
  );
  const [slot, setSlot] = useState(editing?.colorSlot ?? 2);
  const [err, setErr] = useState<'name' | 'duplicate' | null>(null);
  const col = slotColor(t.chart, slot);

  const save = () => {
    const r = saveCategory(db, editing?.id ?? null, { kind, name, icon, colorSlot: slot });
    if (!r.ok) return setErr(r.error);
    bump();
    toast.show(C.saved);
    onClose();
  };
  const archive = () => {
    if (!editing) return;
    Alert.alert(C.archiveTitle, C.archiveBody, [
      { text: C.cancel, style: 'cancel' },
      {
        text: C.archive,
        style: 'destructive',
        onPress: () => {
          archiveCategory(db, editing.id, nowMs());
          bump();
          toast.show(C.archivedToast);
          onClose();
        },
      },
    ]);
  };

  return (
    <View style={{ gap: 18 }} testID="cat-form">
      <SheetTitle title={editing ? C.editTitle : C.newTitle} onClose={onClose} />
      <View style={[styles.preview, { backgroundColor: t.c.subtle }]}>
        <Tile
          icon={icon}
          size={48}
          iconSize={24}
          radius={14}
          bg={{ raw: withAlpha(col, 0.13) }}
          fg={{ raw: col }}
        />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText weight="semibold" numberOfLines={1}>
            {name.trim() || C.namePh.replace(/^e\.g\. /, '')}
          </AppText>
          <AppText variant="caption" weight="regular" color="sub">
            {C.preview(C.kinds[kind])}
          </AppText>
        </View>
      </View>
      {editing ? null : (
        <Segmented
          items={[
            { value: 'expense', label: C.kinds.expense },
            { value: 'extra', label: C.kinds.extra },
          ]}
          value={kind}
          onChange={(v) => {
            setKind(v);
            setErr(null);
          }}
          testID="cat-kind"
        />
      )}
      <Input
        label={C.name}
        icon="pencil"
        value={name}
        onChangeText={(v) => {
          setName(v.slice(0, CATEGORY_NAME_MAX));
          setErr(null);
        }}
        placeholder={C.namePh}
        counter={`${name.length}/${CATEGORY_NAME_MAX}`}
        error={err === 'name' ? C.errName : err === 'duplicate' ? C.errDup : undefined}
        testID="cat-name"
      />
      <View style={{ gap: 8 }}>
        <AppText variant="caption" color="sub">
          {C.icon}
        </AppText>
        <View style={styles.grid}>
          {CATEGORY_ICONS.map((k) => {
            const on = k === icon;
            return (
              <Pressable
                key={k}
                onPress={() => setIcon(k)}
                accessibilityRole="radio"
                accessibilityLabel={k}
                accessibilityState={{ selected: on }}
                style={[
                  styles.iconCell,
                  {
                    backgroundColor: on ? t.c.brandSoft : t.c.surface,
                    borderColor: on ? t.c.brand : t.c.border,
                    borderWidth: on ? 1.5 : 1,
                  },
                ]}
                testID={`cat-icon-${k}`}
              >
                <Icon name={k} size={20} color={on ? 'link' : 'sub'} />
              </Pressable>
            );
          })}
        </View>
      </View>
      <View style={{ gap: 8 }}>
        <AppText variant="caption" color="sub">
          {C.colour}
        </AppText>
        <View style={styles.colours}>
          {t.chart.map((c, i) => {
            const on = i === slot;
            return (
              <Pressable
                key={c + i}
                onPress={() => setSlot(i)}
                accessibilityRole="radio"
                accessibilityLabel={C.colourA11y(i + 1)}
                accessibilityState={{ selected: on }}
                style={[styles.ring, { borderColor: on ? c : 'transparent' }]}
                testID={`cat-colour-${i}`}
              >
                <View style={[styles.dot, { backgroundColor: c }]} />
              </Pressable>
            );
          })}
        </View>
        <AppText variant="caption" weight="regular" color="muted">
          {C.colourHint}
        </AppText>
      </View>
      <View style={styles.actions}>
        {editing && !editing.locked ? (
          <Button
            label={C.archive}
            icon="archive"
            variant="secondary"
            onPress={archive}
            style={styles.archive}
            testID="cat-archive"
          />
        ) : null}
        <Button label={C.save} onPress={save} style={styles.flex1} testID="cat-save" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  preview: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  iconCell: {
    width: '14.6%',
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colours: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  ring: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 32, height: 32, borderRadius: 16 },
  actions: { flexDirection: 'row', gap: 10 },
  archive: { paddingHorizontal: 16 },
  flex1: { flex: 1 },
});
