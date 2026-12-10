import { ne } from 'drizzle-orm';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, Button, Card, Pattern } from '@/components';
import { copy } from '@/copy';
import { useDb } from '@/db/DbProvider';
import { getSettings, setSetting } from '@/db/queries/settings';
import { accounts } from '@/db/schema';
import { SCREEN_PAD, useTheme } from '@/theme';

/**
 * Temporary page after onboarding. App lock (Screen 0) and Home (Screen 2) replace it.
 */
export default function Start() {
  const t = useTheme();
  const { db } = useDb();
  const s = getSettings(db);
  const saved = db.select().from(accounts).where(ne(accounts.type, 'cash')).all().length;

  /** Dev only: puts the app back to a fresh first-open state (keeps the PIN; 1B replaces it). */
  const resetSetup = () => {
    db.delete(accounts).where(ne(accounts.type, 'cash')).run();
    setSetting(db, 'onboarded', false);
    setSetting(db, 'onboarding_step', 1);
    setSetting(db, 'onboarding_draft', '');
    setSetting(db, 'activation_ts', null);
    setSetting(db, 'sms_enabled', false);
    router.replace('/welcome');
  };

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
        <AppText variant="caption" color="muted" testID="start-summary">
          {copy.placeholder.summary(saved, s.sms_enabled)}
        </AppText>
        {__DEV__ ? (
          <>
            <Button
              label={copy.placeholder.gallery}
              icon="arrowR"
              onPress={() => router.push('/dev/gallery')}
            />
            <Button label={copy.placeholder.welcome} variant="secondary" onPress={resetSetup} />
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
