import { Text, type TextProps, type TextStyle } from 'react-native';

import { TYPE, useTheme, type TypeVariant } from '@/theme';
import type { ColorToken } from '@/theme/tokens';

export interface AppTextProps extends TextProps {
  variant?: TypeVariant;
  color?: ColorToken;
  weight?: 'regular' | 'medium' | 'semibold' | 'bold';
  align?: TextStyle['textAlign'];
}

const WEIGHT = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

/** Text in the design's type scale, coloured from tokens only. */
export function AppText({
  variant = 'body',
  color = 'ink',
  weight,
  align,
  style,
  ...rest
}: AppTextProps) {
  const t = useTheme();
  return (
    <Text
      {...rest}
      style={[
        TYPE[variant],
        { color: t.c[color] },
        weight ? { fontFamily: WEIGHT[weight] } : null,
        align ? { textAlign: align } : null,
        style,
      ]}
    />
  );
}
