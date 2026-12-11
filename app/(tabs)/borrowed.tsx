/**
 * Screen 5: Borrowed money (brief Screen 5, §7.5). I borrowed / I lent, Active and Settled.
 * Never income or spending. The unpaid total equals Home's "Borrowed due" (same rule).
 * Every amount goes through <Money> or formatINR(…, { masked }), so the eye hides them all.
 */
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  AppText,
  Badge,
  Button,
  Card,
  Chip,
  Icon,
  InfoBox,
  Money,
  Pattern,
  Segmented,
  Tile,
} from '@/components';
import { BorrowSheet } from '@/components/borrowed/BorrowSheet';
import { DetailsSheet } from '@/components/borrowed/DetailsSheet';
import { PaySheet } from '@/components/borrowed/PaySheet';
import { copy } from '@/copy';
import { useDb } from '@/db/DbProvider';
import { listBorrowings } from '@/db/queries/borrowed';
import {
  amountLeft,
  borrowSummary,
  dueBucket,
  initials,
  matchesBorrowFilter,
  repaidPct,
  sortActive,
  type BorrowFilter,
  type BorrowItem,
  type Direction,
} from '@/domain/borrowed';
import { formatDate } from '@/domain/dates';
import { formatINR } from '@/domain/money';
import { useDataStore } from '@/state/dataStore';
import { HERO, ON_PATTERN, RADIUS, SCREEN_PAD, useTheme } from '@/theme';

const B = copy.borrowed;
const FILTERS: BorrowFilter[] = ['all', 'this_month', 'next_month', 'overdue'];

export default function Borrowed() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { db } = useDb();
  const version = useDataStore((s) => s.version);
  const [now] = useState(() => Date.now());
  const [dir, setDir] = useState<Direction>('borrowed');
  const [tab, setTab] = useState<'active' | 'settled'>('active');
  const [filter, setFilter] = useState<BorrowFilter>('all');
  const [adding, setAdding] = useState(false);
  const [payId, setPayId] = useState<number | null>(null);
  const [detailsId, setDetailsId] = useState<number | null>(null);

  const data = useMemo(() => {
    void version;
    const all = listBorrowings(db, dir);
    const active = sortActive(all.filter((b) => b.status === 'active'));
    const settled = all
      .filter((b) => b.status === 'settled')
      .sort((a, b) => (b.settledOn ?? 0) - (a.settledOn ?? 0));
    const counts = Object.fromEntries(
      FILTERS.map((f) => [f, active.filter((b) => matchesBorrowFilter(b, f, now)).length]),
    ) as Record<BorrowFilter, number>;
    return { all, active, settled, counts, summary: borrowSummary(all, now) };
  }, [db, dir, now, version]);

  const list = data.active.filter((b) => matchesBorrowFilter(b, filter, now));
  const hero = B.hero[dir];
  const isEmpty = data.all.length === 0;
  const payItem = data.all.find((b) => b.id === payId) ?? null;
  const detailsItem = data.all.find((b) => b.id === detailsId) ?? null;

  return (
    <View style={[styles.root, { backgroundColor: t.c.canvas }]}>
      <ScrollView
        testID="borrowed"
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 4 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.between}>
          <AppText variant="title">{B.title}</AppText>
          <Pressable
            onPress={() => setAdding(true)}
            accessibilityRole="button"
            style={[styles.addPill, { backgroundColor: t.c.brand }]}
            testID="bw-add"
          >
            <Icon name="plus" size={18} color="onBrand" />
            <AppText variant="caption" weight="semibold" color="onBrand" style={{ fontSize: 13 }}>
              {B.add}
            </AppText>
          </Pressable>
        </View>

        <Segmented
          items={[
            { value: 'borrowed', label: B.dirs.borrowed },
            { value: 'lent', label: B.dirs.lent },
          ]}
          value={dir}
          onChange={(d) => {
            setDir(d);
            setFilter('all');
          }}
          testID="bw-dir"
        />

        <View
          style={[styles.hero, { backgroundColor: t.c.brand, boxShadow: HERO.shadow }]}
          testID="bw-hero"
        >
          <Pattern kind="hero" />
          <View style={styles.heroInner}>
            <AppText variant="caption" style={{ color: ON_PATTERN.ink, opacity: 0.85 }}>
              {hero.total}
            </AppText>
            <Money
              paise={data.summary.unpaid}
              sign="none"
              variant="hero"
              style={{ color: ON_PATTERN.ink, fontSize: 34, lineHeight: 42 }}
              testID="bw-total"
            />
            <AppText
              variant="caption"
              weight="regular"
              style={{ color: ON_PATTERN.ink, opacity: 0.75 }}
            >
              {data.summary.unpaid === 0 ? hero.none : hero.people(data.summary.people)}
            </AppText>
            <View style={styles.heroBoxes}>
              <HeroBox
                label={B.hero.thisMonth}
                paise={data.summary.dueThisMonth}
                color={HERO.warn}
                testID="bw-this-month"
              />
              <HeroBox
                label={B.hero.nextMonth}
                paise={data.summary.nextMonth}
                color={ON_PATTERN.ink}
                testID="bw-next-month"
              />
              <HeroBox
                label={hero.settled}
                paise={data.summary.settled}
                color={HERO.inc}
                testID="bw-settled"
              />
            </View>
          </View>
        </View>

        <Segmented
          items={[
            { value: 'active', label: B.tabs.active },
            { value: 'settled', label: B.tabs.settled },
          ]}
          value={tab}
          onChange={setTab}
          testID="bw-tab"
        />

        {tab === 'settled' ? (
          data.settled.length === 0 ? (
            <AppText color="sub" style={styles.centerText}>
              {B.empty.settled}
            </AppText>
          ) : (
            data.settled.map((b) => <SettledCard key={b.id} item={b} />)
          )
        ) : isEmpty ? (
          <Card style={styles.empty} testID="bw-empty">
            <Tile icon="hour" size={64} iconSize={28} bg="warnSoft" fg="warn" radius={20} />
            <AppText variant="section" style={{ textAlign: 'center' }}>
              {B.empty[dir].title}
            </AppText>
            <AppText color="sub" style={{ textAlign: 'center' }}>
              {B.empty[dir].body}
            </AppText>
            <Button
              label={B.empty[dir].cta}
              icon="plus"
              onPress={() => setAdding(true)}
              testID="bw-empty-add"
            />
          </Card>
        ) : (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.chipScroll}
              contentContainerStyle={styles.chipRow}
            >
              {FILTERS.map((f) => (
                <Chip
                  key={f}
                  label={B.filters[f]}
                  count={data.counts[f]}
                  on={filter === f}
                  onPress={() => setFilter(f)}
                  testID={`bw-filter-${f}`}
                />
              ))}
            </ScrollView>
            {list.length === 0 ? (
              <AppText color="sub" style={styles.centerText}>
                {B.noneInGroup}
              </AppText>
            ) : (
              list.map((b) => (
                <ActiveCard
                  key={b.id}
                  item={b}
                  now={now}
                  onDetails={() => setDetailsId(b.id)}
                  onPay={() => setPayId(b.id)}
                />
              ))
            )}
          </>
        )}

        {dir === 'lent' ? (
          <InfoBox icon="info">
            <AppText variant="caption">{B.lentInfo}</AppText>
          </InfoBox>
        ) : null}
      </ScrollView>

      <BorrowSheet open={adding} direction={dir} onClose={() => setAdding(false)} />
      <PaySheet item={payItem} onClose={() => setPayId(null)} />
      <DetailsSheet item={detailsItem} onClose={() => setDetailsId(null)} />
    </View>
  );
}

function HeroBox({
  label,
  paise,
  color,
  testID,
}: {
  label: string;
  paise: number;
  color: string;
  testID: string;
}) {
  return (
    <View style={[styles.heroBox, { backgroundColor: HERO.glass }]}>
      <AppText style={{ color: ON_PATTERN.ink, opacity: 0.8, fontSize: 10.5, lineHeight: 14 }}>
        {label}
      </AppText>
      <Money
        paise={paise}
        sign="none"
        weight="semibold"
        style={{ color, fontSize: 15, lineHeight: 20 }}
        testID={testID}
      />
    </View>
  );
}

function ActiveCard({
  item,
  now,
  onDetails,
  onPay,
}: {
  item: BorrowItem;
  now: number;
  onDetails: () => void;
  onPay: () => void;
}) {
  const t = useTheme();
  const dir = item.direction;
  const bucket = dueBucket(item.dueDate, now);
  const overdue = bucket === 'overdue';
  const left = amountLeft(item);
  const pct = repaidPct(item);
  const mode = B.mode[item.receivedVia];
  const dueText =
    item.dueDate === null
      ? ''
      : dir === 'lent'
        ? B.card.by(formatDate(item.dueDate))
        : overdue
          ? B.card.wasDue(formatDate(item.dueDate))
          : B.card.dueBy(formatDate(item.dueDate));
  return (
    <Card
      style={[styles.card, overdue && { borderColor: t.c.exp, borderWidth: 1 }]}
      testID={`bw-card-${item.id}`}
    >
      <View style={styles.rowGap12}>
        <View style={[styles.avatar, { backgroundColor: t.c.subtle }]}>
          <AppText weight="semibold">{initials(item.person)}</AppText>
        </View>
        <View style={styles.flex1}>
          <AppText variant="bodyStrong" weight="semibold" numberOfLines={1}>
            {item.person}
          </AppText>
          <AppText variant="caption" weight="regular" color="muted">
            {dir === 'borrowed'
              ? B.card.borrowedOn(formatDate(item.borrowedOn), mode)
              : B.card.lentOn(formatDate(item.borrowedOn), mode)}
          </AppText>
        </View>
        {overdue ? (
          <View style={[styles.overdue, { backgroundColor: t.c.expSoft }]}>
            <Icon name="alert" size={12} color="exp" />
            <AppText variant="micro" color="exp" style={{ letterSpacing: 0 }}>
              {B.badge.overdue}
            </AppText>
          </View>
        ) : (
          <Badge label={B.badge[bucket]} tone={bucket === 'this_month' ? 'warn' : 'neutral'} />
        )}
      </View>

      <View style={styles.amountRow}>
        <Money
          paise={left}
          sign="none"
          weight="bold"
          style={{ fontSize: 22, lineHeight: 28 }}
          testID={`bw-left-${item.id}`}
        />
        <AppText color="sub">
          {`${dir === 'borrowed' ? B.card.left : B.card.toGetBack}${
            item.paid > 0 ? ` ${B.card.of(formatINR(item.amount, { masked: t.masked }))}` : ''
          }`}
        </AppText>
        <AppText
          variant="caption"
          color={overdue && dir === 'borrowed' ? 'exp' : 'sub'}
          style={styles.dueText}
          numberOfLines={1}
        >
          {dueText}
        </AppText>
      </View>

      {item.paid > 0 ? (
        <View style={{ gap: 4 }}>
          <View style={[styles.track, { backgroundColor: t.c.subtle }]}>
            <View
              style={[styles.fill, { width: `${t.masked ? 0 : pct}%`, backgroundColor: t.c.inc }]}
            />
          </View>
          <AppText variant="caption" weight="regular" color="sub">
            {(dir === 'borrowed' ? B.card.repaid : B.card.received)(
              formatINR(Math.min(item.paid, item.amount), { masked: t.masked }),
              t.masked ? '••' : String(pct),
            )}
          </AppText>
        </View>
      ) : null}

      {item.note ? (
        <View style={styles.rowGap6}>
          <Icon name="note" size={14} color="muted" />
          <AppText
            variant="caption"
            weight="regular"
            color="muted"
            style={[styles.flex1, { fontStyle: 'italic' }]}
          >
            {item.note}
          </AppText>
        </View>
      ) : null}

      <View style={styles.buttons}>
        <Button
          label={B.card.details}
          icon="pencil"
          variant="secondary"
          onPress={onDetails}
          style={styles.btn}
          testID={`bw-details-${item.id}`}
        />
        <Button
          label={dir === 'borrowed' ? B.card.pay : B.card.markReceived}
          icon="checkCircle"
          onPress={onPay}
          style={styles.btn}
          testID={`bw-pay-${item.id}`}
        />
      </View>
    </Card>
  );
}

function SettledCard({ item }: { item: BorrowItem }) {
  const t = useTheme();
  const dir = item.direction;
  const how =
    item.lastMethod === 'cash'
      ? dir === 'borrowed'
        ? B.card.paidCash
        : B.card.gotCash
      : dir === 'borrowed'
        ? B.card.paidBank(item.lastAccount)
        : B.card.gotBank(item.lastAccount);
  return (
    <Card style={[styles.card, { gap: 10 }]} testID={`bw-settled-${item.id}`}>
      <View style={styles.rowGap12}>
        <View style={[styles.avatar, { backgroundColor: t.c.incSoft }]}>
          <Icon name="check" size={18} color="inc" />
        </View>
        <View style={styles.flex1}>
          <AppText variant="bodyStrong" weight="semibold" numberOfLines={1}>
            {item.person}
          </AppText>
          <AppText variant="caption" weight="regular" color="muted">
            {dir === 'borrowed'
              ? B.card.borrowedOn(formatDate(item.borrowedOn), B.mode[item.receivedVia])
              : B.card.lentOn(formatDate(item.borrowedOn), B.mode[item.receivedVia])}
          </AppText>
        </View>
        <Badge label={B.badge.settled} tone="inc" />
      </View>
      <View style={styles.between}>
        <Money
          paise={item.amount}
          sign="none"
          weight="bold"
          style={{ fontSize: 20, lineHeight: 26 }}
        />
        {item.settledOn !== null ? (
          <AppText variant="caption" color="sub">
            {B.card.settledOn(formatDate(item.settledOn))}
          </AppText>
        ) : null}
      </View>
      <View style={styles.rowGap6}>
        <Icon name={item.lastMethod === 'cash' ? 'cash' : 'bank'} size={16} color="sub" />
        <AppText variant="caption" color="sub">
          {how}
        </AppText>
        {item.note ? (
          <AppText
            variant="caption"
            weight="regular"
            color="muted"
            numberOfLines={1}
            style={[styles.flex1, { fontStyle: 'italic', textAlign: 'right' }]}
          >
            {item.note}
          </AppText>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: SCREEN_PAD, paddingBottom: 130, gap: 16 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowGap6: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowGap12: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex1: { flex: 1 },
  addPill: {
    height: 40,
    paddingLeft: 10,
    paddingRight: 14,
    gap: 4,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.pill,
  },
  hero: { height: 190, borderRadius: 24, overflow: 'hidden' },
  heroInner: { flex: 1, paddingTop: 18, paddingHorizontal: 18, paddingBottom: 14, gap: 4 },
  heroBoxes: { flexDirection: 'row', gap: 8, marginTop: 'auto' },
  heroBox: { flex: 1, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 10 },
  chipScroll: { marginHorizontal: -SCREEN_PAD, flexGrow: 0 },
  chipRow: { paddingHorizontal: SCREEN_PAD, gap: 8 },
  centerText: { textAlign: 'center', paddingVertical: 24 },
  empty: { alignItems: 'center', gap: 12, paddingVertical: 28, paddingHorizontal: 20 },
  card: { padding: 16, gap: 12 },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overdue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingVertical: 3,
    paddingHorizontal: 7,
    borderRadius: 7,
  },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  dueText: { flex: 1, textAlign: 'right' },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
  buttons: { flexDirection: 'row', gap: 10 },
  btn: { flex: 1, height: 44 },
});
