import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, Button, Card, Pattern } from '@/components';
import { copy } from '@/copy';
import { SCREEN_PAD, useTheme } from '@/theme';

/**
 * Temporary page after Welcome. Screen 1 (onboarding) replaces it.
 */
export default function Start() {
  const t = useTheme();
  return (
    <SafeAreaView style={[styles.root, { backgroundColor: t.c.canvas }]}>
      <View style={styles.hero}>
        <Pattern kind="hero" />
        <AppText variant="title" style={{ color: t.c.insInk }}>
          {copy.app.name}
        </AppText>
      </View>
      <Card style={styles.card}>
        <AppText variant="section">{copy.placeholder.title}</AppText>
        <AppText color="sub">{copy.placeholder.body}</AppText>
        {__DEV__ ? (
          <>
            <Button
              label={copy.placeholder.gallery}
              icon="arrowR"
              onPress={() => router.push('/dev/gallery')}
            />
            <Button
              label={copy.placeholder.welcome}
              variant="secondary"
              onPress={() => router.replace('/welcome')}
            />
          </>
        ) : null}
      </Card>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, padding: SCREEN_PAD, gap: 16 },
  hero: {
    height: 180,
    borderRadius: 24,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    padding: 20,
  },
  card: { padding: 16, gap: 12 },
});
