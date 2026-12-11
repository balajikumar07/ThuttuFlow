/**
 * 7I Ignored senders and spam keywords. OTPs are always skipped by the parser (Phase 9);
 * this list adds senders/words the user never wants read. Text that looks like an SMS
 * header ("VK-PAYTMB") becomes a sender, anything else a keyword.
 */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Card, Icon, InfoBox, Tile } from '@/components';
import { SubHeader } from '@/components/SubHeader';
import { useToast } from '@/components/Toast';
import { copy } from '@/copy';
import { useDb } from '@/db/DbProvider';
import { addIgnored, deleteIgnored, listIgnored, looksLikeSender } from '@/db/queries/profile';
import { useDataStore } from '@/state/dataStore';
import { FONT, RADIUS, SCREEN_PAD, useTheme } from '@/theme';

const S = copy.profile.ignoredScr;

export default function Ignored() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { db } = useDb();
  const toast = useToast();
  const version = useDataStore((s) => s.version);
  const bump = useDataStore((s) => s.bump);
  const [text, setText] = useState('');
  const rows = useMemo(() => {
    void version;
    return listIgnored(db);
  }, [db, version]);
  const senders = rows.filter((r) => r.type === 'sender');
  const keywords = rows.filter((r) => r.type === 'keyword');

  const add = () => {
    const raw = text.trim();
    if (!raw) return;
    const ok = addIgnored(db, looksLikeSender(raw) ? 'sender' : 'keyword', raw);
    toast.show(ok ? S.added : S.dup);
    if (ok) {
      setText('');
      bump();
    }
  };
  const remove = (id: number) => {
    deleteIgnored(db, id);
    bump();
  };

  return (
    <View style={[styles.root, { backgroundColor: t.c.canvas, paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" testID="ignored">
        <SubHeader title={S.title} onBack={() => router.back()} />
        <InfoBox icon="shield">{S.info}</InfoBox>
        <View style={styles.addRow}>
          <View
            style={[
              styles.field,
              { backgroundColor: t.c.surface, borderColor: text ? t.c.brand : t.c.border },
            ]}
          >
            <Icon name="ban" size={20} color="muted" />
            <TextInput
              value={text}
              onChangeText={setText}
              onSubmitEditing={add}
              placeholder={S.ph}
              placeholderTextColor={t.c.muted}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              maxLength={40}
              style={[styles.input, { color: t.c.ink }]}
              testID="ignored-input"
            />
          </View>
          <Pressable
            onPress={add}
            accessibilityRole="button"
            accessibilityLabel={S.add}
            style={[styles.plus, { backgroundColor: t.c.brand }]}
            testID="ignored-add"
          >
            <Icon name="plus" size={22} color="onBrand" />
          </Pressable>
        </View>

        <View style={styles.group}>
          <AppText variant="micro" color="sub" style={styles.label}>
            {S.senders(senders.length)}
          </AppText>
          {senders.length === 0 ? (
            <AppText variant="caption" weight="regular" color="muted" style={styles.label}>
              {S.noSenders}
            </AppText>
          ) : (
            <Card style={styles.list}>
              {senders.map((r, i) => (
                <View
                  key={r.id}
                  style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: t.c.border }]}
                  testID={`ignored-${r.id}`}
                >
                  <Tile icon="ban" size={32} iconSize={16} bg="subtle" fg="sub" radius={10} />
                  <View style={styles.flex1}>
                    <AppText style={styles.mono}>{r.pattern}</AppText>
                    <AppText variant="caption" weight="regular" color="sub">
                      {S.senderSub}
                    </AppText>
                  </View>
                  <Pressable
                    onPress={() => remove(r.id)}
                    accessibilityRole="button"
                    accessibilityLabel={S.remove(r.pattern)}
                    hitSlop={10}
                    testID={`ignored-del-${r.id}`}
                  >
                    <Icon name="x" size={18} color="muted" />
                  </Pressable>
                </View>
              ))}
            </Card>
          )}
        </View>

        <View style={styles.group}>
          <AppText variant="micro" color="sub" style={styles.label}>
            {S.keywords(keywords.length)}
          </AppText>
          {keywords.length === 0 ? (
            <AppText variant="caption" weight="regular" color="muted" style={styles.label}>
              {S.noKeywords}
            </AppText>
          ) : (
            <View style={styles.chips}>
              {keywords.map((r) => (
                <Pressable
                  key={r.id}
                  onPress={() => remove(r.id)}
                  accessibilityRole="button"
                  accessibilityLabel={S.remove(r.pattern)}
                  style={[styles.chip, { backgroundColor: t.c.surface, borderColor: t.c.border }]}
                  testID={`ignored-${r.id}`}
                >
                  <AppText variant="caption">{r.pattern}</AppText>
                  <Icon name="x" size={14} color="muted" />
                </Pressable>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: SCREEN_PAD, paddingBottom: 40, gap: 16 },
  flex1: { flex: 1, minWidth: 0, gap: 2 },
  addRow: { flexDirection: 'row', gap: 8 },
  field: {
    flex: 1,
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  input: { flex: 1, fontFamily: FONT.regular, fontSize: 14, padding: 0 },
  plus: { width: 48, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  group: { gap: 8 },
  label: { paddingHorizontal: 4, textTransform: 'uppercase', letterSpacing: 0.8 },
  list: { paddingHorizontal: 14, paddingVertical: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  mono: { fontFamily: 'monospace', fontSize: 13, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 12,
    paddingRight: 10,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
});
