import { Pressable, StyleSheet } from 'react-native';

import { RADIUS, useTheme } from '@/theme';

import { AppText } from './AppText';
import { Icon } from './Icon';
import type { IconName } from './iconNames';

export interface ChipProps {
  label: string;
  on?: boolean;
  /** Show a ▾ caret (filter chips that open a picker). */
  caret?: boolean;
  icon?: IconName;
  count?: number;
  onPress?: () => void;
  testID?: string;
}

/** `.chip` / `.chip.on`: 40 high pill; on = brandSoft fill, brand border, link text. */
export function Chip({ label, on, caret, icon, count, onPress, testID }: ChipProps) {
  const t = useTheme();
  const fg = on ? 'link' : 'ink';
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      accessibilityLabel={count !== undefined ? `${label}, ${count}` : label}
      style={[
        styles.chip,
        {
          backgroundColor: on ? t.c.brandSoft : t.c.surface,
          borderColor: on ? t.c.brand : t.c.border,
        },
      ]}
    >
      {icon ? <Icon name={icon} size={16} color={fg} /> : null}
      <AppText variant="caption" color={fg} weight={on ? 'semibold' : 'medium'} style={styles.text}>
        {label}
      </AppText>
      {count !== undefined ? (
        <AppText
          variant="caption"
          color={on ? 'link' : 'muted'}
          weight="semibold"
          style={styles.text}
        >
          {count}
        </AppText>
      ) : null}
      {caret ? <Icon name="chevD" size={16} color={fg} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    height: 40,
    paddingLeft: 14,
    paddingRight: 12,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
  },
  text: { fontSize: 12.5 },
});
