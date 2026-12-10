import { Pressable, StyleSheet, View } from 'react-native';

import { RADIUS, useTheme } from '@/theme';

import { AppText } from './AppText';
import { Sheet } from './Sheet';

export interface DayPickerSheetProps {
  open: boolean;
  title: string;
  body?: string;
  value: number | null;
  onPick: (day: number) => void;
  onClose: () => void;
}

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

/**
 * Day of month 1–31 (billing date, due date). New UI: no design frame exists; built from the
 * sheet, chip and token styles. Days 29–31 fall back to the month's last day (cardCycle).
 */
export function DayPickerSheet({ open, title, body, value, onPick, onClose }: DayPickerSheetProps) {
  const t = useTheme();
  return (
    <Sheet open={open} onClose={onClose}>
      <View style={styles.head}>
        <AppText variant="section">{title}</AppText>
        {body ? (
          <AppText variant="caption" color="sub">
            {body}
          </AppText>
        ) : null}
      </View>
      <View style={styles.grid} accessibilityRole="radiogroup">
        {DAYS.map((d) => {
          const on = d === value;
          return (
            <Pressable
              key={d}
              testID={`day-${d}`}
              onPress={() => onPick(d)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              style={[
                styles.day,
                {
                  backgroundColor: on ? t.c.brand : t.c.subtle,
                  borderColor: on ? t.c.brand : t.c.border,
                },
              ]}
            >
              <AppText variant="bodyStrong" color={on ? 'onBrand' : 'ink'}>
                {String(d)}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  head: { gap: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  day: {
    width: 42,
    height: 42,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
