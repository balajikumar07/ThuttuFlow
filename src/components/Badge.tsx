import { View } from 'react-native';

import { RADIUS, useTheme } from '@/theme';
import type { ColorToken } from '@/theme/tokens';

import { AppText } from './AppText';

export type BadgeTone = 'inc' | 'exp' | 'warn' | 'xfer' | 'brand' | 'neutral';

const TONES: Record<BadgeTone, [bg: ColorToken, fg: ColorToken]> = {
  inc: ['incSoft', 'inc'],
  exp: ['expSoft', 'exp'],
  warn: ['warnSoft', 'warn'],
  xfer: ['xferSoft', 'xfer'],
  brand: ['brandSoft', 'link'],
  neutral: ['subtle', 'sub'],
};

/** `.badge`: 10.5/600, 3×7 padding, radius 7. */
export function Badge({ label, tone = 'neutral' }: { label: string; tone?: BadgeTone }) {
  const t = useTheme();
  const [bg, fg] = TONES[tone];
  return (
    <View
      style={{
        backgroundColor: t.c[bg],
        borderRadius: RADIUS.badge,
        paddingVertical: 3,
        paddingHorizontal: 7,
        alignSelf: 'flex-start',
      }}
    >
      <AppText
        variant="micro"
        color={fg}
        style={{ fontSize: 10.5, lineHeight: 13, letterSpacing: 0.21 }}
        numberOfLines={1}
      >
        {label}
      </AppText>
    </View>
  );
}
