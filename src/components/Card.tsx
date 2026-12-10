import { View, type ViewProps } from 'react-native';

import { RADIUS, shadowStyle, useTheme } from '@/theme';

/** `.card`: surface, 1 px border, radius 18, token shadow (none in dark). */
export function Card({ style, ...rest }: ViewProps) {
  const t = useTheme();
  return (
    <View
      {...rest}
      style={[
        {
          backgroundColor: t.c.surface,
          borderColor: t.c.border,
          borderWidth: 1,
          borderRadius: RADIUS.card,
        },
        shadowStyle(t.c.shadow),
        style,
      ]}
    />
  );
}
