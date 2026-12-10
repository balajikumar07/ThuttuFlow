import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme';

import { AppText } from './AppText';
import { Icon } from './Icon';
import type { IconName } from './iconNames';
import { Sheet } from './Sheet';

export interface Option<T> {
  value: T;
  label: string;
  sub?: string;
  icon?: IconName;
}

export interface OptionSheetProps<T> {
  open: boolean;
  title: string;
  options: readonly Option<T>[];
  value: T;
  onPick: (value: T) => void;
  onClose: () => void;
  empty?: string;
  testID?: string;
}

/** Pick one: radio list in a bottom sheet (filters, month, accounts). New UI in the design's style. */
export function OptionSheet<T>({
  open,
  title,
  options,
  value,
  onPick,
  onClose,
  empty,
  testID,
}: OptionSheetProps<T>) {
  const t = useTheme();
  return (
    <Sheet open={open} onClose={onClose} title={title} testID={testID}>
      <View style={[styles.list, { borderColor: t.c.border, backgroundColor: t.c.surface }]}>
        {options.length === 0 && empty ? (
          <AppText color="sub" style={styles.empty}>
            {empty}
          </AppText>
        ) : null}
        {options.map((o, i) => {
          const on = o.value === value;
          return (
            <Pressable
              key={String(o.value)}
              testID={testID ? `${testID}-${i}` : undefined}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => {
                onPick(o.value);
                onClose();
              }}
              style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: t.c.border }]}
            >
              {o.icon ? <Icon name={o.icon} size={20} color={on ? 'link' : 'sub'} /> : null}
              <View style={styles.text}>
                <AppText weight={on ? 'semibold' : 'regular'}>{o.label}</AppText>
                {o.sub ? (
                  <AppText variant="caption" weight="regular" color="muted">
                    {o.sub}
                  </AppText>
                ) : null}
              </View>
              {on ? (
                <View style={[styles.radio, { backgroundColor: t.c.brand }]}>
                  <Icon name="check" size={12} color="onBrand" />
                </View>
              ) : (
                <View style={[styles.radio, { borderWidth: 1.5, borderColor: t.c.strong }]} />
              )}
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { borderRadius: 14, borderWidth: 1, paddingHorizontal: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, minHeight: 48 },
  text: { flex: 1, gap: 1 },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: { paddingVertical: 16 },
});
