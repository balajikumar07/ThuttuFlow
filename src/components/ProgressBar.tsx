import { View } from 'react-native';

import { RADIUS, useTheme } from '@/theme';
import type { ColorToken } from '@/theme/tokens';

export interface ProgressBarProps {
  /** 0–1. Values above 1 fill the bar. */
  value: number;
  tone?: ColorToken | { raw: string };
  height?: number;
  track?: ColorToken;
}

/** Thin rounded progress bar (budgets, card utilisation, repayments). */
export function ProgressBar({
  value,
  tone = 'brand',
  height = 6,
  track = 'subtle',
}: ProgressBarProps) {
  const t = useTheme();
  const pct = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  const fill = typeof tone === 'string' ? t.c[tone] : tone.raw;
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(pct * 100) }}
      style={{ height, borderRadius: RADIUS.pill, backgroundColor: t.c[track], overflow: 'hidden' }}
    >
      <View
        style={{ width: `${pct * 100}%`, height, borderRadius: RADIUS.pill, backgroundColor: fill }}
      />
    </View>
  );
}
