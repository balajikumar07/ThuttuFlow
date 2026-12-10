import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { CARD_ART_INK, CARD_ART_SHADOW, CARD_GRAD, EMV, FONT, RADIUS, useTheme } from '@/theme';

import { AppText } from './AppText';
import { Icon } from './Icon';
import { Pattern } from './Patterns';

export interface CardArtProps {
  nickname: string;
  /** 0–4 digits typed so far. A cursor shows while fewer than 4. */
  last4: string;
  height?: number;
  /** Home: limit and due line under the digits. */
  footer?: ReactNode;
  style?: ViewStyle;
  /** pattern = theme card pattern (default); gradient = the design's second card style. */
  art?: CardArtKind;
  /** Small label before the NFC icon, e.g. the bank ("HDFC"). */
  brand?: string;
  testID?: string;
}

export type CardArtKind = 'pattern' | 'gradient';

/** `.cc` credit-card art: theme card pattern, nickname, NFC, EMV chip, "•••• 1234". */
export function CardArt({
  nickname,
  last4,
  height = 150,
  footer,
  style,
  art = 'pattern',
  brand,
  testID,
}: CardArtProps) {
  const ink = useCardInk(art);
  return (
    <View
      testID={testID}
      style={[styles.card, { height, boxShadow: CARD_ART_SHADOW }, style]}
      accessible
      accessibilityLabel={`${nickname || ' '} •••• ${last4}`}
    >
      {art === 'gradient' ? <GradientArt /> : <Pattern kind="card" />}
      <View style={styles.top}>
        <AppText weight="semibold" numberOfLines={1} style={[styles.name, { color: ink }]}>
          {nickname}
        </AppText>
        <View style={styles.brandRow}>
          {brand ? (
            <AppText numberOfLines={1} style={[styles.brand, { color: ink }]}>
              {brand.toUpperCase()}
            </AppText>
          ) : null}
          <Icon name="nfc" size={20} color={{ raw: ink }} />
        </View>
      </View>
      <Chip />
      <Text style={[styles.digits, { color: ink }]}>
        {'•••• '}
        {last4}
        {last4.length < 4 ? <Text style={styles.cursor}>_</Text> : null}
      </Text>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </View>
  );
}

/** Ink colour for text drawn on the card art. */
export function useCardInk(art: CardArtKind = 'pattern'): string {
  const name = useTheme().name;
  return art === 'gradient' ? CARD_GRAD[name].ink : CARD_ART_INK[name];
}

const RINGS = [30, 52, 74, 96, 118, 140];

function GradientArt() {
  const g = CARD_GRAD[useTheme().name];
  return (
    <Svg
      style={StyleSheet.absoluteFill}
      width="100%"
      height="100%"
      viewBox="0 0 320 180"
      preserveAspectRatio="xMaxYMin slice"
    >
      <Defs>
        <LinearGradient id="cardgrad" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={g.from} />
          <Stop offset="1" stopColor={g.to} />
        </LinearGradient>
      </Defs>
      <Rect width="320" height="180" fill="url(#cardgrad)" />
      {RINGS.map((r, i) => (
        <Circle
          key={r}
          cx={290}
          cy={-10}
          r={r}
          fill="none"
          stroke={g.ring}
          strokeOpacity={0.45 - i * 0.06}
          strokeWidth={1.4}
        />
      ))}
      <Rect x="0" y="174" width="320" height="6" fill={g.stripe} opacity={0.9} />
    </Svg>
  );
}

function Chip() {
  return (
    <View style={[styles.emv, { borderColor: EMV.edge }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="emv" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={EMV.from} />
            <Stop offset="0.55" stopColor={EMV.mid} />
            <Stop offset="1" stopColor={EMV.to} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#emv)" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    borderRadius: RADIUS.cardArt,
    overflow: 'hidden',
    paddingVertical: 16,
    paddingHorizontal: 18,
  },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  name: { fontSize: 14, flexShrink: 1 },
  emv: {
    width: 38,
    height: 28,
    borderRadius: 6,
    overflow: 'hidden',
    marginTop: 14,
    borderWidth: 1,
  },
  digits: {
    fontFamily: FONT.medium,
    fontSize: 15,
    letterSpacing: 2.1,
    marginTop: 12,
    fontVariant: ['tabular-nums'],
  },
  cursor: { opacity: 0.4 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brand: { fontSize: 11, fontWeight: '600', letterSpacing: 0.9, opacity: 0.85 },
  footer: { marginTop: 'auto' },
});
