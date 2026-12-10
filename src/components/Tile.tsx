import { View } from 'react-native';

import { useTheme } from '@/theme';
import type { ColorToken } from '@/theme/tokens';

import { Icon } from './Icon';
import type { IconName } from './iconNames';

export interface TileProps {
  icon: IconName;
  size?: number;
  iconSize?: number;
  bg?: ColorToken | { raw: string };
  fg?: ColorToken | { raw: string };
  /** 'circle' (default) or a corner radius such as 12. */
  radius?: 'circle' | number;
}

/** `tile()` in the design: an icon centred on a soft square or circle. */
export function Tile({
  icon,
  size = 42,
  iconSize = 20,
  bg = 'brandSoft',
  fg = 'link',
  radius = 'circle',
}: TileProps) {
  const t = useTheme();
  const background = typeof bg === 'string' ? t.c[bg] : bg.raw;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius === 'circle' ? size / 2 : radius,
        backgroundColor: background,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name={icon} size={iconSize} color={fg} />
    </View>
  );
}
