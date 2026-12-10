import { ActivityIndicator, Pressable, StyleSheet, type ViewStyle } from 'react-native';

import { RADIUS, useTheme } from '@/theme';
import type { ColorToken } from '@/theme/tokens';

import { AppText } from './AppText';
import { Icon } from './Icon';
import type { IconName } from './iconNames';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'dashed';

export interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  icon?: IconName;
  /** Put the icon after the label ("Get started →"). */
  iconAfter?: boolean;
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
  testID?: string;
}

/** `.btn.p` (52 high, brand), `.btn.s` (48, surface + strong border), `.btn.g` (48, link text). */
export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  iconAfter,
  disabled,
  loading,
  style,
  testID,
}: ButtonProps) {
  const t = useTheme();
  const fg: ColorToken =
    variant === 'primary' ? 'onBrand' : variant === 'secondary' ? 'ink' : 'link';
  const box: ViewStyle =
    variant === 'primary'
      ? { height: 52, backgroundColor: t.c.brand }
      : variant === 'secondary'
        ? { height: 48, backgroundColor: t.c.surface, borderWidth: 1, borderColor: t.c.strong }
        : variant === 'dashed'
          ? { height: 48, borderWidth: 1.5, borderStyle: 'dashed', borderColor: t.c.link }
          : { height: 48 };
  const off = disabled || loading;
  return (
    <Pressable
      testID={testID}
      disabled={!!off}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      style={({ pressed }) => [
        styles.base,
        box,
        { opacity: off ? 0.5 : pressed ? 0.85 : 1 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={t.c[fg]} />
      ) : (
        <>
          {icon && !iconAfter ? <Icon name={icon} size={20} color={fg} /> : null}
          <AppText variant="bodyStrong" weight="semibold" color={fg}>
            {label}
          </AppText>
          {icon && iconAfter ? <Icon name={icon} size={20} color={fg} /> : null}
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    width: '100%',
    borderRadius: RADIUS.button,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
});
