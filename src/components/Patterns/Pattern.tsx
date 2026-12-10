import { useId, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

import { HERITAGE_PAT, OCEAN_PAT, useTheme } from '@/theme';
import type { ThemeName } from '@/theme/tokens';

import {
  heritageBands,
  heritageCard,
  oceanCardCurves,
  oceanShore,
  type PatternKind,
} from './geometry';

interface ArtProps {
  w: number;
  h: number;
  kind: PatternKind;
  id: string;
}

function OceanArt({ w, h, kind, id }: ArtProps) {
  if (kind === 'card') {
    return (
      <>
        <Defs>
          <LinearGradient id={`${id}c`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={OCEAN_PAT.cardFrom} />
            <Stop offset="1" stopColor={OCEAN_PAT.cardTo} />
          </LinearGradient>
        </Defs>
        <Rect width={w} height={h} fill={`url(#${id}c)`} />
        {oceanCardCurves(w, h).map((c, i) => (
          <Path key={i} d={c.d} stroke={OCEAN_PAT.white} strokeOpacity={c.opacity} fill="none" />
        ))}
      </>
    );
  }
  const shore = oceanShore(w, h, kind);
  const [s0, s1, s2] = OCEAN_PAT.seaStops;
  return (
    <>
      <Defs>
        <RadialGradient id={`${id}s`} cx="0.2" cy="0.15" r="1.1">
          <Stop offset="0" stopColor={s0} />
          <Stop offset="0.55" stopColor={s1} />
          <Stop offset="1" stopColor={s2} />
        </RadialGradient>
        <LinearGradient id={`${id}d`} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={OCEAN_PAT.sandFrom} />
          <Stop offset="1" stopColor={OCEAN_PAT.sandTo} />
        </LinearGradient>
      </Defs>
      <Rect width={w} height={h} fill={`url(#${id}s)`} />
      {shore.ripples.map((d, i) => (
        <Path
          key={`r${i}`}
          d={d}
          stroke={OCEAN_PAT.ripple}
          strokeOpacity={0.22}
          strokeWidth={1.2}
          fill="none"
        />
      ))}
      <Path d={shore.sand} fill={`url(#${id}d)`} opacity={0.96} />
      {shore.foam.map((f, i) => (
        <Path
          key={`f${i}`}
          d={f.d}
          stroke={OCEAN_PAT.white}
          strokeOpacity={f.opacity}
          strokeWidth={f.width}
          fill="none"
        />
      ))}
    </>
  );
}

function HeritageArt({ w, h, kind, id }: ArtProps) {
  if (kind === 'card') {
    const g = heritageCard(w, h);
    return (
      <>
        <Defs>
          <LinearGradient id={`${id}c`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={HERITAGE_PAT.cardFrom} />
            <Stop offset="1" stopColor={HERITAGE_PAT.cardTo} />
          </LinearGradient>
        </Defs>
        <Rect width={w} height={h} fill={`url(#${id}c)`} />
        {g.rings.map((r, i) => (
          <Circle
            key={i}
            cx={r.cx}
            cy={r.cy}
            r={r.r}
            stroke={HERITAGE_PAT.gold}
            strokeWidth={1.6}
            fill="none"
            strokeOpacity={0.45}
          />
        ))}
        <Rect
          x={g.stripe.x}
          y={0}
          width={g.stripe.width}
          height={h}
          fill={HERITAGE_PAT.red}
          opacity={0.9}
        />
        {g.ticks.map((tk, i) => (
          <Rect
            key={`t${i}`}
            x={tk.x}
            y={tk.y}
            width={14}
            height={8}
            fill={HERITAGE_PAT.maroon}
            opacity={0.5}
          />
        ))}
      </>
    );
  }
  const g = heritageBands(w, h);
  const lock = kind === 'lock';
  return (
    <>
      <Defs>
        {lock ? (
          <LinearGradient id={`${id}o`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={HERITAGE_PAT.shadeLock} stopOpacity={0.45} />
            <Stop offset="1" stopColor={HERITAGE_PAT.shadeLock} stopOpacity={0.72} />
          </LinearGradient>
        ) : (
          <LinearGradient id={`${id}o`} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={HERITAGE_PAT.shade} stopOpacity={0.74} />
            <Stop offset="0.65" stopColor={HERITAGE_PAT.shade} stopOpacity={0.25} />
            <Stop offset="1" stopColor={HERITAGE_PAT.shade} stopOpacity={0} />
          </LinearGradient>
        )}
      </Defs>
      {g.bands.map((b, i) => (
        <Rect key={`b${i}`} x={b.x} width={b.width} height={h} fill={HERITAGE_PAT.bands[i]} />
      ))}
      <Path
        d={g.zigzag}
        stroke={HERITAGE_PAT.maroon}
        strokeWidth={2.5}
        fill="none"
        strokeOpacity={0.55}
      />
      {g.deepRings.map((r, i) => (
        <Circle
          key={`d${i}`}
          cx={r.cx}
          cy={r.cy}
          r={r.r}
          stroke={HERITAGE_PAT.deep}
          strokeWidth={1.6}
          fill="none"
          strokeOpacity={0.6}
        />
      ))}
      {g.goldRings.map((r, i) => (
        <Circle
          key={`g${i}`}
          cx={r.cx}
          cy={r.cy}
          r={r.r}
          stroke={HERITAGE_PAT.gold}
          strokeWidth={1.6}
          fill="none"
          strokeOpacity={0.6}
        />
      ))}
      <Path
        d={g.wave}
        stroke={HERITAGE_PAT.gold}
        strokeWidth={1.6}
        fill="none"
        strokeOpacity={0.6}
      />
      {g.bars.map((b, i) => (
        <Rect
          key={`w${i}`}
          x={b.x}
          y={b.y}
          width={b.width}
          height={9}
          fill={HERITAGE_PAT.maroon}
          opacity={0.45}
        />
      ))}
      <Rect width={w} height={h} fill={`url(#${id}o)`} />
    </>
  );
}

export interface PatternProps {
  kind: PatternKind;
  /** Defaults to the active theme. Patterns are mode-independent. */
  theme?: ThemeName;
  testID?: string;
}

/**
 * Fills its parent (absolute) with the theme pattern: hero (Home/Borrowed summary),
 * card (credit-card art) or lock (lock screen header). Measures itself, then draws.
 */
export function Pattern({ kind, theme, testID }: PatternProps) {
  const t = useTheme();
  const id = `p${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (!size || size.w !== width || size.h !== height) setSize({ w: width, h: height });
  };
  const name = theme ?? t.name;
  const Art = name === 'ocean' ? OceanArt : HeritageArt;
  return (
    <View testID={testID} style={StyleSheet.absoluteFill} onLayout={onLayout} pointerEvents="none">
      {size && size.w > 0 && size.h > 0 ? (
        <Svg
          width={size.w}
          height={size.h}
          viewBox={`0 0 ${size.w} ${size.h}`}
          preserveAspectRatio="none"
        >
          <Art w={size.w} h={size.h} kind={kind} id={id} />
        </Svg>
      ) : null}
    </View>
  );
}
