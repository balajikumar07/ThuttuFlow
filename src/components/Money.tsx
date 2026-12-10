import { StyleSheet, View, type TextStyle } from 'react-native';

import { copy } from '@/copy';
import { formatINR, type Paise, type SignMode } from '@/domain/money';
import { TABULAR, TYPE, useTheme, type TypeVariant } from '@/theme';

import { AppText } from './AppText';
import { Icon } from './Icon';

export type MoneyKind = 'inc' | 'exp' | 'xfer' | 'neutral';

export interface MoneyProps {
  paise: Paise;
  /** Default: inc → plus, exp → minus, xfer → none, neutral → auto. */
  sign?: SignMode;
  kind?: MoneyKind;
  variant?: TypeVariant;
  /** Override the weight (amount rows in the design are 600). */
  weight?: 'regular' | 'medium' | 'semibold' | 'bold';
  /** Show the ⇄ icon before transfers (default true for kind="xfer"). */
  xferIcon?: boolean;
  style?: TextStyle;
  testID?: string;
}

const DEFAULT_SIGN: Record<MoneyKind, SignMode> = {
  inc: 'plus',
  exp: 'minus',
  xfer: 'none',
  neutral: 'auto',
};

/**
 * Every amount on every screen goes through <Money>, so the privacy mask is automatic.
 * Income green, expense red, transfer neutral with ⇄ and no sign.
 */
export function Money({
  paise,
  sign,
  kind = 'neutral',
  variant = 'bodyStrong',
  weight,
  xferIcon,
  style,
  testID,
}: MoneyProps) {
  const t = useTheme();
  const masked = t.masked;
  const text = formatINR(paise, { sign: sign ?? DEFAULT_SIGN[kind], masked });
  const color = masked ? 'sub' : kind === 'neutral' ? 'ink' : kind;
  const showIcon = (xferIcon ?? kind === 'xfer') && !masked;
  const label = masked
    ? copy.money.maskedA11y
    : kind === 'xfer'
      ? `${copy.money.transferA11y} ${text}`
      : text;

  const body = (
    <AppText
      testID={testID}
      variant={variant}
      color={color}
      weight={weight}
      style={[TABULAR, style]}
      accessibilityLabel={showIcon ? undefined : label}
      numberOfLines={1}
    >
      {text}
    </AppText>
  );
  if (!showIcon) return body;
  const iconSize = Math.round(TYPE[variant].fontSize * 0.95);
  return (
    <View style={styles.row} accessible accessibilityLabel={label}>
      <Icon name="swap" size={iconSize} color={color} />
      {body}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: 4 } });
