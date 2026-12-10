import { router } from 'expo-router';
import { NavigationBar } from 'expo-navigation-bar';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef } from 'react';
import { Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { AppText } from '@/components/AppText';
import { Icon } from '@/components/Icon';
import { copy } from '@/copy';
import { isSwipeUp } from '@/navigation/entry';
import { BRAND_LIGHT, FONT, WELCOME, useTheme, withAlpha } from '@/theme';

const W = copy.welcome;
const BG = require('../assets/images/welcome-bg.jpg');

/**
 * Screen W: first open only. A fixed photo layout; only the emblem, quote mark, divider and
 * the word "freedom" follow the theme (BRAND_LIGHT). Swipe up, or tap the bottom area, to start.
 */
export default function Welcome() {
  const t = useTheme();
  const b = BRAND_LIGHT[t.name];
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const small = height < 700;

  const leaving = useRef(false);
  const start = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    // Screen 1 will point this at onboarding 1A.
    router.replace('/start');
  }, []);

  const pan = usePanGesture({
    runOnJS: true,
    activeOffsetY: [-12, 12],
    failOffsetX: [-40, 40],
    onDeactivate: (e) => {
      if (!e.canceled && isSwipeUp(e.translationY, e.velocityY)) start();
    },
  });

  return (
    <GestureDetector gesture={pan}>
      <View testID="welcome" style={[styles.root, { backgroundColor: WELCOME.photoFallback }]}>
        <Image
          testID="welcome-photo"
          source={BG}
          resizeMode="cover"
          // Explicit size: without it Image uses the file's own size (736×1592) and only the
          // top-left corner shows.
          style={styles.photo}
          accessibilityIgnoresInvertColors
        />
        <StatusBar style="dark" />
        <NavigationBar style="light" />

        <View style={[styles.top, { paddingTop: insets.top + 12 }]}>
          <View style={styles.brandRow}>
            <View style={[styles.emblem, { backgroundColor: b }]}>
              <Icon name="shield" size={18} color={{ raw: WELCOME.white }} />
            </View>
            <AppText variant="section" style={{ color: WELCOME.ink }}>
              {copy.app.name}
            </AppText>
          </View>

          <View style={[styles.glass, { marginTop: small ? 16 : 24 }]}>
            <Icon name="quote" size={24} color={{ raw: b }} />
            <Text
              style={[
                styles.quote,
                small && { fontSize: 24, lineHeight: 30 },
                { color: WELCOME.ink },
              ]}
              accessibilityRole="header"
            >
              {W.quoteA}
              <Text style={{ color: b }}>{W.quoteAccent}</Text>
              {W.quoteEnd}
            </Text>
            <View style={[styles.divider, { backgroundColor: b }]} />
            <AppText variant="bodyStrong" style={{ color: WELCOME.sub }}>
              {W.remember}
            </AppText>
          </View>
        </View>

        <View style={styles.grow} />

        <Pressable
          testID="welcome-start"
          onPress={start}
          accessibilityRole="button"
          accessibilityLabel={W.startA11y}
          accessibilityHint={W.startHint}
          style={[
            styles.bottom,
            { paddingTop: small ? 72 : 120, paddingBottom: insets.bottom + (small ? 20 : 32) },
          ]}
        >
          <BottomFade />
          <AppText variant="body" align="center" style={{ color: WELCOME.onFade }}>
            {W.tagline}
          </AppText>
          <Bob>
            <View
              style={[
                styles.chevron,
                { backgroundColor: withAlpha(b, 0x55 / 255), borderColor: WELCOME.chevronBorder },
              ]}
            >
              <Icon name="chevsUp" size={24} color={{ raw: WELCOME.white }} />
            </View>
          </Bob>
          <AppText variant="bodyStrong" weight="semibold" style={{ color: WELCOME.white }}>
            {W.swipe}
          </AppText>
          <View style={styles.privacy}>
            <Icon name="lock" size={16} color={{ raw: WELCOME.lockIcon }} />
            <AppText variant="caption" style={{ color: WELCOME.onFadeMuted }}>
              {W.privacy}
            </AppText>
          </View>
        </Pressable>
      </View>
    </GestureDetector>
  );
}

/** The design's bottom gradient: transparent → .55 at 40% → .85. */
function BottomFade() {
  const f = WELCOME.fade;
  return (
    <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" pointerEvents="none">
      <Defs>
        <LinearGradient id="welcomeFade" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={f.color} stopOpacity={f.stops[0]} />
          <Stop offset={String(f.mid)} stopColor={f.color} stopOpacity={f.stops[1]} />
          <Stop offset="1" stopColor={f.color} stopOpacity={f.stops[2]} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill="url(#welcomeFade)" />
    </Svg>
  );
}

/** `.bob`: up 6 px and back, 1.2 s, forever. */
function Bob({ children }: { children: React.ReactNode }) {
  const y = useSharedValue(0);
  useEffect(() => {
    const ease = Easing.inOut(Easing.ease);
    y.value = withRepeat(
      withSequence(
        withTiming(-6, { duration: 600, easing: ease }),
        withTiming(0, { duration: 600, easing: ease }),
      ),
      -1,
    );
  }, [y]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  photo: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  top: { paddingHorizontal: 16 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  emblem: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  glass: {
    backgroundColor: WELCOME.glassBg,
    borderColor: WELCOME.glassBorder,
    borderWidth: 1,
    borderRadius: 24,
    padding: 20,
    boxShadow: WELCOME.glassShadow,
  },
  quote: {
    fontFamily: FONT.bold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.56,
    marginTop: 12,
  },
  divider: { width: 32, height: 3, borderRadius: 2, marginTop: 14, marginBottom: 12 },
  grow: { flex: 1 },
  bottom: { alignItems: 'center', gap: 16, paddingHorizontal: 16 },
  chevron: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
