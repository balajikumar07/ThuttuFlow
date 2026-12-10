import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { CARD_ART_INK, CARD_ART_SHADOW, EMV, FONT, RADIUS, useTheme } from '@/theme';

import { AppText } from './AppText';
import { Icon } from './Icon';
import { Pattern } from './Patterns';

export interface CardArtProps {
  nickname: string;
  /** 0–4 digits typed so far. A cursor shows while fewer than 4. */
  last4: string;
  height?: number;
  testID?: string;
}

/** `.cc` credit-card art: theme card pattern, nickname, NFC, EMV chip, "•••• 1234". */
export function CardArt({ nickname, last4, height = 150, testID }: CardArtProps) {
  const t = useTheme();
  const ink = CARD_ART_INK[t.name];
  return (
    <View
      testID={testID}
      style={[styles.card, { height, boxShadow: CARD_ART_SHADOW }]}
      accessible
      accessibilityLabel={`${nickname || ' '} •••• ${last4}`}
    >
      <Pattern kind="card" />
      <View style={styles.top}>
        <AppText weight="semibold" numberOfLines={1} style={[styles.name, { color: ink }]}>
          {nickname}
        </AppText>
        <Icon name="nfc" size={20} color={{ raw: ink }} />
      </View>
      <Chip />
      <Text style={[styles.digits, { color: ink }]}>
        {'•••• '}
        {last4}
        {last4.length < 4 ? <Text style={styles.cursor}>_</Text> : null}
      </Text>
    </View>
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
});
