/**
 * 7H Merchant auto-rules: keyword → category. Rules also come from "Always assign" in 3B.
 * Stored only on this phone.
 */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Button, Card, Icon, InfoBox, Input, Tile } from '@/components';
import { isIconName } from '@/components/iconNames';
import { AddPill, SheetTitle } from '@/components/profile/parts';
import { Sheet } from '@/components/Sheet';
import { SubHeader } from '@/components/SubHeader';
import { useToast } from '@/components/Toast';
import { copy } from '@/copy';
import { useDb } from '@/db/DbProvider';
import { listCategories, saveMerchantRule } from '@/db/queries/ledger';
import { cleanRuleKeyword, deleteRule, listRules } from '@/db/queries/profile';
import { nowMs } from '@/domain/dates';
import { useDataStore } from '@/state/dataStore';
import { SCREEN_PAD, slotColor, useTheme, withAlpha } from '@/theme';

const S = copy.profile.rulesScr;

export default function Rules() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { db } = useDb();
  const toast = useToast();
  const version = useDataStore((s) => s.version);
  const bump = useDataStore((s) => s.bump);
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const rules = useMemo(() => {
    void version;
    return listRules(db);
  }, [db, version]);
  const shown = rules.filter(
    (r) =>
      !q.trim() ||
      r.keyword.toLowerCase().includes(q.trim().toLowerCase()) ||
      r.category.toLowerCase().includes(q.trim().toLowerCase()),
  );

  return (
    <View style={[styles.root, { backgroundColor: t.c.canvas, paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={styles.scroll} testID="rules">
        <SubHeader
          title={S.title}
          onBack={() => router.back()}
          right={<AddPill label={S.add} onPress={() => setAdding(true)} testID="rules-add" />}
        />
        <InfoBox icon="spark">{S.info}</InfoBox>
        <Input label="" icon="search" value={q} onChangeText={setQ} placeholder={S.search} testID="rules-search" />
        {rules.length === 0 ? (
          <AppText color="sub" align="center" style={styles.empty}>
            {S.empty}
          </AppText>
        ) : shown.length === 0 ? (
          <AppText color="sub" align="center" style={styles.empty}>
            {S.none}
          </AppText>
        ) : (
          <Card style={styles.list}>
            {shown.map((r, i) => {
              const c = slotColor(t.chart, r.colorSlot);
              return (
                <View
                  key={r.id}
                  style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: t.c.border }]}
                  testID={`rule-${r.id}`}
                >
                  <View style={[styles.kw, { backgroundColor: t.c.subtle }]}>
                    <AppText style={styles.kwText}>{r.keyword.toUpperCase()}</AppText>
                  </View>
                  <Icon name="arrowR" size={14} color="muted" />
                  <Tile
                    icon={isIconName(r.icon) ? r.icon : 'more'}
                    size={28}
                    iconSize={14}
                    bg={{ raw: withAlpha(c, 0.13) }}
                    fg={{ raw: c }}
                    radius={8}
                  />
                  <AppText variant="caption" weight="medium" style={styles.flex1} numberOfLines={1}>
                    {r.category}
                  </AppText>
                  <AppText variant="caption" color="muted">
                    {S.uses(r.uses)}
                  </AppText>
                  <Pressable
                    onPress={() => {
                      deleteRule(db, r.id);
                      bump();
                      toast.show(S.deleted);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={S.remove(r.keyword)}
                    hitSlop={10}
                    style={styles.del}
                    testID={`rule-del-${r.id}`}
                  >
                    <Icon name="trash" size={16} color="muted" />
                  </Pressable>
                </View>
              );
            })}
          </Card>
        )}
        <AppText variant="caption" weight="regular" color="muted" align="center">
          {S.count(rules.length)}
        </AppText>
      </ScrollView>
      <Sheet open={adding} onClose={() => setAdding(false)} snapPoints={['85%']} testID="rule-sheet">
        {adding ? <RuleBody onClose={() => setAdding(false)} /> : null}
      </Sheet>
    </View>
  );
}

export function RuleBody({ onClose }: { onClose: () => void }) {
  const t = useTheme();
  const { db } = useDb();
  const toast = useToast();
  const bump = useDataStore((s) => s.bump);
  const cats = useMemo(() => listCategories(db).filter((c) => c.kind === 'expense'), [db]);
  const [kw, setKw] = useState('');
  const [cat, setCat] = useState<number | null>(null);
  const [err, setErr] = useState<'kw' | 'cat' | null>(null);
  const R = S.sheet;

  const save = () => {
    const k = cleanRuleKeyword(kw);
    if (k.length < 2) return setErr('kw');
    if (cat === null) return setErr('cat');
    saveMerchantRule(db, k, cat, nowMs());
    bump();
    toast.show(R.saved);
    onClose();
  };

  return (
    <View style={{ gap: 18 }} testID="rule-form">
      <SheetTitle title={R.title} onClose={onClose} />
      <Input
        label={R.keyword}
        icon="spark"
        value={kw}
        onChangeText={(v) => {
          setKw(cleanRuleKeyword(v));
          setErr(null);
        }}
        autoCapitalize="characters"
        placeholder={R.keywordPh}
        error={err === 'kw' ? R.errKeyword : undefined}
        testID="rule-keyword"
      />
      <View style={{ gap: 8 }}>
        <AppText variant="caption" color="sub">
          {R.category}
        </AppText>
        <View style={styles.grid}>
          {cats.map((c) => {
            const on = c.id === cat;
            return (
              <Pressable
                key={c.id}
                onPress={() => {
                  setCat(c.id);
                  setErr(null);
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                style={[
                  styles.cell,
                  {
                    borderColor: on ? t.c.brand : t.c.border,
                    borderWidth: on ? 1.5 : 1,
                    backgroundColor: on ? t.c.brandSoft : t.c.surface,
                  },
                ]}
                testID={`rule-cat-${c.id}`}
              >
                <Icon name={isIconName(c.icon) ? c.icon : 'more'} size={20} color={on ? 'link' : 'sub'} />
                <AppText variant="caption" color={on ? 'link' : 'sub'} numberOfLines={1}>
                  {c.name}
                </AppText>
              </Pressable>
            );
          })}
        </View>
        {err === 'cat' ? (
          <AppText variant="caption" color="exp">
            {R.errCategory}
          </AppText>
        ) : null}
      </View>
      <Button label={R.save} onPress={save} testID="rule-save" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: SCREEN_PAD, paddingBottom: 40, gap: 14 },
  flex1: { flex: 1, minWidth: 0 },
  empty: { paddingVertical: 24 },
  list: { paddingHorizontal: 14, paddingVertical: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  kw: { paddingVertical: 4, paddingHorizontal: 8, borderRadius: 8 },
  kwText: { fontSize: 11.5, lineHeight: 15, fontWeight: '700', letterSpacing: 0.4 },
  del: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: {
    width: '31.5%',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: 12,
  },
});
