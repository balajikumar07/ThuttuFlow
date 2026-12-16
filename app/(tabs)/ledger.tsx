/**
 * Screen 3: Ledger. One month at a time, oldest first by default, grouped by day.
 * In / Out leave transfers out. Search matches merchant, note, account, category or amount.
 * Smart search (offline): the same box reads plain words ("petrol october above 500") into
 * filters, shown as removable chips; "where do I put …" offers a category.
 */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, SectionList, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Button, Card, Chip, Icon, Money, Tile } from '@/components';
import { isIconName } from '@/components/iconNames';
import { OptionSheet, type Option } from '@/components/OptionSheet';
import { TxDetailSheet } from '@/components/tx/TxDetailSheet';
import { TxRow } from '@/components/tx/TxRow';
import { copy } from '@/copy';
import { useDb } from '@/db/DbProvider';
import { listAccounts, listCategories, loadRows } from '@/db/queries/ledger';
import { listRules } from '@/db/queries/profile';
import { monthLabel, monthRange, recentMonths } from '@/domain/dates';
import {
  accountShort,
  groupByDay,
  isFiltered,
  totals,
  upiApps,
  type LedgerRow,
  type TypeFilter,
} from '@/domain/ledger';
import { formatINR } from '@/domain/money';
import { isSmart, parseSmartQuery, removePart, smartFilterRows, type SmartPart } from '@/domain/smartSearch';
import { useAddSheet } from '@/state/addSheetStore';
import { useDataStore } from '@/state/dataStore';
import { useLedgerStore } from '@/state/ledgerStore';
import { useUiStore } from '@/state/uiStore';
import { RADIUS, SCREEN_PAD, TYPE, useTheme } from '@/theme';

const G = copy.ledger;
type Picker = 'month' | 'type' | 'account' | 'upi' | 'category' | null;

const TYPE_ORDER: TypeFilter[] = ['all', 'debit', 'credit', 'self', 'bill'];

export default function Ledger() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { db } = useDb();

  const version = useDataStore((s) => s.version);
  const showAdd = useAddSheet((s) => s.show);
  const { month, filter, order, setMonth, setFilter, clear, toggleOrder } = useLedgerStore();
  const [picker, setPicker] = useState<Picker>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const [now] = useState(() => Date.now());
  const masked = useUiStore((s) => s.masked);

  const accounts = useMemo(() => listAccounts(db), [db]);
  const categories = useMemo(() => listCategories(db), [db]);
  const rules = useMemo(() => {
    void version;
    return listRules(db);
  }, [db, version]);
  const smart = useMemo(
    () => parseSmartQuery(filter.q, { categories, accounts, rules, now }),
    [filter.q, categories, accounts, rules, now],
  );
  const smartOn = isSmart(smart);

  // A date in the search ("1 oct to 15 nov") replaces the month and may cross months.
  const range = smart.range ?? monthRange(month);
  const all = useMemo(() => {
    void version;
    return loadRows(db, range);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, range.start, range.end, version]);

  const rows = useMemo(() => smartFilterRows(all, filter, smart), [all, filter, smart]);
  const sum = totals(rows);
  const sections = useMemo(() => groupByDay(rows, order), [rows, order]);
  const active = isFiltered(filter);
  const openRow: LedgerRow | null = openId === null ? null : (all.find((r) => r.id === openId) ?? null);

  const accountName = accounts.find((a) => a.id === filter.accountId);
  const categoryName = categories.find((c) => c.id === filter.categoryId)?.name;

  const options: Record<Exclude<Picker, null>, { title: string; options: Option<unknown>[]; value: unknown }> = {
    month: {
      title: copy.home.pickMonth,
      value: month,
      options: recentMonths(now, 12).map((k) => ({ value: k, label: monthLabel(k) })),
    },
    type: {
      title: G.pickType,
      value: filter.type,
      options: TYPE_ORDER.map((k) => ({ value: k, label: G.types[k] })),
    },
    account: {
      title: G.pickAccount,
      value: filter.accountId,
      options: [
        { value: null, label: G.allAccounts },
        ...accounts.map((a) => ({
          value: a.id,
          label: accountShort(a),
          icon: (a.type === 'card' ? 'card' : a.type === 'cash' ? 'cash' : 'bank') as 'card',
        })),
      ],
    },
    upi: {
      title: G.pickUpi,
      value: filter.upi,
      options: [{ value: null, label: G.allUpi }, ...upiApps(all).map((u) => ({ value: u, label: u }))],
    },
    category: {
      title: G.pickCategory,
      value: filter.categoryId,
      options: [
        { value: null, label: G.any },
        ...categories
          .filter((c) => c.kind !== 'system' || c.systemCode === 'uncategorized' || c.systemCode === 'salary')
          .map((c) => ({ value: c.id, label: c.name })),
      ],
    },
  };

  const pick = (v: unknown) => {
    switch (picker) {
      case 'month': {
        setMonth(v as string);
        // Picking a month replaces a date typed in the search.
        const date = smart.parts.find((p) => p.kind === 'date');
        if (date) setFilter({ q: removePart(filter.q, date) });
        break;
      }
      case 'type':
        setFilter({ type: v as TypeFilter });
        break;
      case 'account':
        setFilter({ accountId: v as number | null });
        break;
      case 'upi':
        setFilter({ upi: v as string | null });
        break;
      case 'category':
        setFilter({ categoryId: v as number | null });
        break;
    }
  };

  const partLabel = (p: SmartPart): string => {
    if (p.kind !== 'amount') return p.label;
    const f = (x: number) => formatINR(x, { masked });
    if (p.min != null && p.max != null) return G.smart.between(f(p.min), f(p.max));
    return p.min != null ? G.smart.above(f(p.min)) : G.smart.under(f(p.max ?? 0));
  };

  // "Where do I put …" or a shop name: offer the category.
  const hintCat = categories.find((c) => c.id === smart.hint) ?? null;
  const textPart = smart.parts.find((p) => p.kind === 'text');
  const showHint = smart.where || (hintCat !== null && !!textPart);
  const addHere = () => {
    if (!hintCat) return showAdd('exp');
    showAdd(hintCat.kind === 'extra' ? 'inc' : 'exp', { categoryId: hintCat.id });
  };
  const hintCard = showHint ? (
    <Card style={styles.hint} testID="ledger-hint">
      <View style={[styles.row, { gap: 12 }]}>
        <Tile
          icon={hintCat && isIconName(hintCat.icon) ? hintCat.icon : 'search'}
          size={40}
          iconSize={20}
          bg="brandSoft"
          fg="link"
          radius={12}
        />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText weight="semibold">
            {!hintCat
              ? G.smart.noHint
              : smart.where
                ? G.smart.goesIn(hintCat.name)
                : G.smart.usually(smart.words.join(' '), hintCat.name)}
          </AppText>
          <AppText variant="caption" color="sub">
            {!hintCat ? G.smart.noHintBody : smart.where ? G.smart.goesInBody : G.smart.usuallyBody}
          </AppText>
        </View>
      </View>
      <View style={[styles.row, { gap: 8, marginTop: 12 }]}>
        {hintCat && !smart.where && textPart ? (
          <Button
            label={G.smart.seeAll(hintCat.name)}
            variant="secondary"
            onPress={() => {
              setFilter({ q: removePart(filter.q, textPart), categoryId: hintCat.id });
            }}
            style={{ flex: 1 }}
            testID="ledger-hint-all"
          />
        ) : null}
        <Button
          label={hintCat ? G.smart.addHere : G.smart.add}
          icon="plus"
          onPress={addHere}
          style={{ flex: 1 }}
          testID="ledger-hint-add"
        />
      </View>
    </Card>
  ) : null;

  const header = (
    <View style={{ backgroundColor: t.c.canvas, paddingTop: insets.top }}>
      <View style={[styles.between, styles.titleRow]}>
        <AppText variant="title">{G.title}</AppText>
        <View style={[styles.row, { gap: 4 }]}>
          <Pressable
            testID="ledger-sort"
            onPress={toggleOrder}
            accessibilityRole="button"
            style={[styles.sort, { backgroundColor: t.c.brandSoft }]}
          >
            <Icon name={order === 'asc' ? 'up' : 'down'} size={16} color="link" />
            <AppText variant="caption" weight="semibold" color="link" style={{ fontSize: 13 }}>
              {order === 'asc' ? G.sortAsc : G.sortDesc}
            </AppText>
          </Pressable>
          <Pressable
            onPress={() => router.push('/reports')}
            testID="ledger-export"
            accessibilityRole="button"
            accessibilityLabel={G.export}
            style={styles.iconBtn}
          >
            <Icon name="dl" size={22} />
          </Pressable>
        </View>
      </View>
      <View style={styles.searchWrap}>
        <View style={[styles.search, { backgroundColor: t.c.surface, borderColor: t.c.border }]}>
          <Icon name="search" size={20} color="muted" />
          <TextInput
            testID="ledger-search"
            value={filter.q}
            onChangeText={(q) => setFilter({ q })}
            placeholder={G.search}
            placeholderTextColor={t.c.muted}
            style={[styles.searchInput, TYPE.body, { color: t.c.ink }]}
            returnKeyType="search"
            autoCorrect={false}
          />
          {filter.q ? (
            <Pressable onPress={() => setFilter({ q: '' })} accessibilityLabel={G.clearSearch} hitSlop={10}>
              <Icon name="x" size={18} color="muted" />
            </Pressable>
          ) : null}
        </View>
      </View>
      {smartOn ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
          keyboardShouldPersistTaps="handled"
          testID="ledger-smart"
        >
          <AppText variant="caption" color="sub">
            {G.smart.understood}
          </AppText>
          {smart.parts
            .filter((p) => p.kind !== 'where')
            .map((p, i) => {
              const label = partLabel(p);
              return (
                <Chip
                  key={`${p.kind}-${i}`}
                  label={label}
                  on
                  icon="x"
                  onPress={() => setFilter({ q: removePart(filter.q, p) })}
                  testID={`ledger-smart-${p.kind}`}
                />
              );
            })}
        </ScrollView>
      ) : null}
      {hintCard}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        <Chip
          label={smart.rangeLabel ?? monthLabel(month)}
          on
          caret
          onPress={() => setPicker('month')}
          testID="ledger-chip-month"
        />
        <Chip
          label={filter.type === 'all' ? G.types.all : G.typeChip(G.types[filter.type])}
          on={filter.type !== 'all'}
          caret
          onPress={() => setPicker('type')}
          testID="ledger-chip-type"
        />
        <Chip
          label={accountName ? accountShort(accountName) : G.allAccounts}
          on={!!accountName}
          caret
          onPress={() => setPicker('account')}
        />
        <Chip
          label={filter.upi ? G.upiChip(filter.upi) : G.allUpi}
          on={!!filter.upi}
          caret
          onPress={() => setPicker('upi')}
        />
        <Chip
          label={categoryName ?? G.category}
          on={!!categoryName}
          caret
          onPress={() => setPicker('category')}
        />
        {filter.review ? (
          <Chip label={G.needsReview} on icon="x" onPress={() => setFilter({ review: false })} />
        ) : null}
        {active ? (
          <Pressable onPress={clear} accessibilityRole="button" style={styles.clearAll} testID="ledger-clear">
            <AppText variant="caption" weight="semibold" color="exp">
              {G.clearAll}
            </AppText>
          </Pressable>
        ) : null}
      </ScrollView>
      <Card style={styles.strip}>
        <StripCell label={G.count}>
          <AppText weight="semibold" testID="ledger-count" style={{ fontSize: 15 }}>
            {G.txns(sum.count)}
          </AppText>
        </StripCell>
        <StripCell label={G.inLabel} divider>
          <Money paise={sum.inPaise} kind="inc" weight="semibold" style={{ fontSize: 15 }} />
        </StripCell>
        <StripCell label={G.outLabel} divider>
          <Money paise={sum.outPaise} kind="exp" weight="semibold" style={{ fontSize: 15 }} />
        </StripCell>
      </Card>
    </View>
  );

  const emptyBody =
    all.length === 0 && !active ? (
      <View style={styles.empty} testID="ledger-empty">
        <Tile icon="inbox" size={64} iconSize={28} bg="subtle" fg="muted" />
        <AppText variant="section">{G.emptyTitle}</AppText>
        <AppText color="sub" align="center">
          {G.emptyBody}
        </AppText>
        <Button label={G.addManual} icon="plus" onPress={() => showAdd('exp')} style={{ marginTop: 8 }} />
      </View>
    ) : (
      <View style={styles.empty} testID="ledger-nomatch">
        <Tile icon="search" size={64} iconSize={28} bg="subtle" fg="muted" />
        <AppText variant="section" align="center">
          {G.noMatchTitle}
        </AppText>
        <AppText color="sub" align="center">
          {G.noMatchBody}
        </AppText>
        <Button
          label={G.clearFilters}
          icon="x"
          variant="secondary"
          onPress={clear}
          style={{ marginTop: 8, alignSelf: 'center', paddingHorizontal: 20 }}
        />
      </View>
    );

  return (
    <View style={[styles.root, { backgroundColor: t.c.canvas }]}>
      <SectionList
        testID="ledger-list"
        sections={sections}
        keyExtractor={(r) => String(r.id)}
        ListHeaderComponent={header}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 130 }}
        ListEmptyComponent={emptyBody}
        renderSectionHeader={({ section }) => (
          <View style={[styles.between, styles.dayHead]}>
            <AppText variant="caption" weight="semibold">
              {section.title}
            </AppText>
            <View style={[styles.row, { gap: 4 }]}>
              <AppText variant="caption" color="sub">
                {G.dailyNet}
              </AppText>
              <Money paise={section.net} kind={section.net >= 0 ? 'inc' : 'exp'} variant="caption" weight="semibold" />
            </View>
          </View>
        )}
        renderItem={({ item, index, section }) => {
          const first = index === 0;
          const last = index === section.data.length - 1;
          return (
            <View
              style={[
                styles.itemCard,
                {
                  backgroundColor: t.c.surface,
                  borderColor: t.c.border,
                  borderTopWidth: first ? 1 : 0,
                  borderBottomWidth: last ? 1 : 0,
                  borderTopLeftRadius: first ? RADIUS.card : 0,
                  borderTopRightRadius: first ? RADIUS.card : 0,
                  borderBottomLeftRadius: last ? RADIUS.card : 0,
                  borderBottomRightRadius: last ? RADIUS.card : 0,
                },
              ]}
            >
              <TxRow row={item} showNote divider={!first} onPress={() => setOpenId(item.id)} />
            </View>
          );
        }}
      />

      {picker ? (
        <OptionSheet
          open
          title={options[picker].title}
          options={options[picker].options}
          value={options[picker].value}
          onPick={pick}
          onClose={() => setPicker(null)}
          empty={picker === 'upi' ? G.noUpi : undefined}
          testID={`ledger-pick-${picker}`}
        />
      ) : null}

      <TxDetailSheet row={openRow} onClose={() => setOpenId(null)} />
    </View>
  );
}

function StripCell({ label, children, divider }: { label: string; children: React.ReactNode; divider?: boolean }) {
  const t = useTheme();
  return (
    <View style={[styles.cell, divider && { borderLeftWidth: 1, borderLeftColor: t.c.border }]}>
      <AppText variant="caption" color="sub">
        {label}
      </AppText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  titleRow: { paddingTop: 4, paddingBottom: 10, paddingHorizontal: SCREEN_PAD },
  sort: {
    height: 40,
    paddingHorizontal: 12,
    gap: 6,
    borderRadius: RADIUS.pill,
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  searchWrap: { paddingHorizontal: SCREEN_PAD, paddingBottom: 10 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 48,
    borderRadius: RADIUS.input,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  searchInput: { flex: 1, paddingVertical: 0 },
  chips: { gap: 8, paddingHorizontal: SCREEN_PAD, paddingBottom: 12, alignItems: 'center' },
  clearAll: { height: 36, justifyContent: 'center', paddingHorizontal: 8 },
  strip: { marginHorizontal: SCREEN_PAD, marginTop: 4, paddingVertical: 12, flexDirection: 'row' },
  hint: { marginHorizontal: SCREEN_PAD, marginBottom: 12, padding: 14 },
  cell: { flex: 1, alignItems: 'center', gap: 2 },
  dayHead: { paddingHorizontal: SCREEN_PAD + 4, paddingTop: 18, paddingBottom: 8 },
  itemCard: { marginHorizontal: SCREEN_PAD, paddingHorizontal: 14, borderLeftWidth: 1, borderRightWidth: 1 },
  empty: { alignItems: 'center', gap: 12, paddingVertical: 48, paddingHorizontal: 24 },
});
