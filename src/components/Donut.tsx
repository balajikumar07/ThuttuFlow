import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import type { Paise } from '@/domain/money';
import { slotColor, useTheme } from '@/theme';

import { AppText } from './AppText';
import { donutArcs } from './donutGeometry';
import { Money } from './Money';

export interface DonutProps {
  segments: readonly { value: Paise; slot: number }[];
  /** Centre amount (masked automatically). */
  total: Paise;
  caption: string;
  size?: number;
}

/** Category donut (`donut()` in the design): r 70, 18 stroke, 3 px gaps, starts at 12 o'clock. */
export function Donut({ segments, total, caption, size = 180 }: DonutProps) {
  const t = useTheme();
  const r = (70 / 180) * size;
  const c = 2 * Math.PI * r;
  const mid = size / 2;
  const arcs = donutArcs(segments, r);
  const empty = arcs.length === 0;
  return (
    <View style={{ width: size, height: size, alignSelf: 'center' }}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {empty ? (
          <Circle
            cx={mid}
            cy={mid}
            r={r}
            fill="none"
            stroke={t.c.strong}
            strokeWidth={16}
            strokeDasharray="6 8"
          />
        ) : (
          arcs.map((a, i) => (
            <Circle
              key={i}
              cx={mid}
              cy={mid}
              r={r}
              fill="none"
              stroke={slotColor(t.chart, a.slot)}
              strokeWidth={18}
              strokeDasharray={`${a.length.toFixed(1)} ${c.toFixed(1)}`}
              strokeDashoffset={a.offset.toFixed(1)}
              transform={`rotate(-90 ${mid} ${mid})`}
            />
          ))
        )}
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.centre]}>
        <Money paise={total} variant="section" weight="bold" style={styles.total} />
        <AppText variant="caption" color="sub">
          {caption}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  centre: { alignItems: 'center', justifyContent: 'center' },
  total: { fontSize: 20, lineHeight: 26 },
});
