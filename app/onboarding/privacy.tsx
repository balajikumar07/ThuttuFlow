import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Icon, Pattern, Tile, isIconName } from '@/components';
import { ObScreen } from '@/components/onboarding/ObScreen';
import { copy } from '@/copy';
import { goToStep, useOnboardingStep } from '@/navigation/onboardingNav';
import { ON_PATTERN } from '@/theme';

const P = copy.onboarding.privacy;

/** 1A · Privacy promise. */
export default function Privacy() {
  useOnboardingStep(1);
  return (
    <ObScreen
      testID="ob-1a"
      step={1}
      title={P.title}
      body={P.body}
      lead={<Hero />}
      footer={
        <Button
          testID="ob-next"
          label={P.cta}
          icon="arrowR"
          iconAfter
          onPress={() => goToStep(2)}
        />
      }
    >
      <View style={styles.points}>
        {P.points.map((p) => (
          <Card key={p.title} style={styles.point}>
            <Tile
              icon={isIconName(p.icon) ? p.icon : 'shield'}
              size={40}
              iconSize={20}
              bg="brandSoft"
              fg="link"
              radius={12}
            />
            <View style={styles.pointText}>
              <AppText variant="bodyStrong">{p.title}</AppText>
              <AppText color="sub">{p.body}</AppText>
            </View>
          </Card>
        ))}
      </View>
    </ObScreen>
  );
}

function Hero() {
  return (
    <View style={styles.hero}>
      <Pattern kind="hero" />
      <View style={styles.heroInner}>
        <View style={styles.emblem}>
          <Icon name="shield" size={24} color={{ raw: ON_PATTERN.ink }} />
        </View>
        <View style={styles.grow} />
        <AppText variant="caption" style={styles.eyebrow}>
          {P.eyebrow}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { height: 150, borderRadius: 24, overflow: 'hidden' },
  heroInner: { flex: 1, padding: 20, gap: 10 },
  emblem: {
    width: 48,
    height: 48,
    borderRadius: 13.4,
    backgroundColor: ON_PATTERN.glassBg,
    borderColor: ON_PATTERN.glassBorder,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grow: { flex: 1 },
  eyebrow: { color: ON_PATTERN.ink, opacity: 0.85, letterSpacing: 0.72 },
  points: { gap: 12 },
  point: { flexDirection: 'row', padding: 16, gap: 12, alignItems: 'flex-start' },
  pointText: { flex: 1, gap: 4 },
});
