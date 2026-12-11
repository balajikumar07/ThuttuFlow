/**
 * Screen 2: Home on real data (brief §7).
 * Spent = bank + card + cash expenses. Income includes extra money. Transfers, card bills and
 * borrowed money never count. Every amount goes through <Money>, so the eye masks them all.
 */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import {
  AppText,
  Badge,
  Button,
  Card,
  CardArt,
  Donut,
  Icon,
  Money,
  Pattern,
  Segmented,
  Tile,
  type IconName,
} from '@/components';
import { useCardInk, type CardArtKind } from '@/components/CardArt';
import { OptionSheet } from '@/components/OptionSheet';
import { TxRow } from '@/components/tx/TxRow';
import { copy } from '@/copy';
import { useDb } from '@/db/DbProvider';
import { activeBorrowings, listAccounts, loadRows, needsReviewCount } from '@/db/queries/ledger';
import { txAddedSince } from '@/db/queries/reports';
import { getSettings, setSetting } from '@/db/queries/settings';
import {
  cardCycle,
  formatDate,
  formatDayMonth,
  formatTimeIST,
  greetingIST,
  monthKeyOf,
  monthLabel,
  monthName,
  monthRange,
  recentMonths,
  shiftMonth,
  dayKeyOf,
  type MonthKey,
} from '@/domain/dates';
import {
  bankFlow,
  borrowedDue,
  cardUnbilled,
  monthSummary,
  spendByCategory,
  utilisation,
  type SpendScope,
} from '@/domain/home';
import { percentOf, spendingInsight } from '@/domain/insights';
import { formatINR } from '@/domain/money';
import {
  backupNudge,
  SNOOZE_DISMISS_DAYS,
  SNOOZE_LATER_DAYS,
  snoozeUntil,
} from '@/domain/reports';
import { useAccountsUi } from '@/state/accountsStore';
import { useAddSheet } from '@/state/addSheetStore';
import { useDataStore } from '@/state/dataStore';
import { useLedgerStore } from '@/state/ledgerStore';
import { useUiStore } from '@/state/uiStore';
import {
  BANK_CARD,
  HERO,
  ON_PATTERN,
  RADIUS,
  SCREEN_PAD,
  shadowStyle,
  slotColor,
  useTheme,
  withAlpha,
} from '@/theme';

const H = copy.home;

export default function Home() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { db } = useDb();
  const version = useDataStore((s) => s.version);
  const masked = useUiStore((s) => s.masked);
  const toggleMasked = useUiStore((s) => s.toggleMasked);
  const setMode = useUiStore((s) => s.setMode);
  const showAdd = useAddSheet((s) => s.show);
  const openLedger = useLedgerStore((s) => s.open);

  const [now] = useState(() => Date.now());
  const [month, setMonth] = useState<MonthKey>(() => monthKeyOf(now));
  const [monthOpen, setMonthOpen] = useState(false);
  const [scope, setScope] = useState<SpendScope>('all');

  const data = useMemo(() => {
    void version;
    const range = monthRange(month);
    const rows = loadRows(db, range);
    const prevRows = loadRows(db, monthRange(shiftMonth(month, -1)));
    const accounts = listAccounts(db);
    const settings = getSettings(db);
    // Card cycles can start last month: load from 2 months back to cover them.
    const cycleRows = loadRows(db, {
      start: monthRange(shiftMonth(monthKeyOf(now), -2)).start,
      end: now + 1,
    });
    return {
      rows,
      summary: monthSummary(rows),
      prevByCat: spendByCategory(prevRows, 'all'),
      accounts,
      cycleRows,
      settings,
      review: needsReviewCount(db),
      borrowed: borrowedDue(activeBorrowings(db), monthRange(monthKeyOf(now)).end),
      recent: [...rows].sort((a, b) => b.occurredAt - a.occurredAt || b.id - a.id).slice(0, 5),
      nudge: backupNudge(settings, txAddedSince(db, null), now),
      sinceBackup: txAddedSince(db, settings.last_backup_ts),
    };
  }, [db, month, now, version]);

  const byCat = useMemo(() => spendByCategory(data.rows, scope), [data.rows, scope]);
  const scopeTotal = byCat.reduce((s, c) => s + c.paise, 0);
  const insight = useMemo(
    () => spendingInsight(spendByCategory(data.rows, 'all'), data.prevByCat),
    [data.rows, data.prevByCat],
  );
  const empty = data.rows.length === 0;
  const cards = data.accounts.filter((a) => a.type === 'card');
  const banks = data.accounts.filter((a) => a.type === 'bank');

  const goLedger = (f?: Parameters<typeof openLedger>[1]) => {
    openLedger(month, f);
    router.navigate('/ledger');
  };

  const bump = useDataStore((s) => s.bump);
  const snooze = (days: number) => {
    setSetting(db, 'backup_snooze_until', snoozeUntil(Date.now(), days));
    bump();
  };

  const quick: { icon: IconName; label: string; onPress: () => void; id: string }[] = [
    { id: 'extra', icon: 'plus', label: H.quick.extra, onPress: () => showAdd('inc') },
    {
      id: 'cash',
      icon: 'cash',
      label: H.quick.cash,
      onPress: () => showAdd('exp', { cash: true }),
    },
    { id: 'borrowed', icon: 'hour', label: H.quick.borrowed, onPress: () => showAdd('bor') },
    { id: 'export', icon: 'dl', label: H.quick.export, onPress: () => router.push('/reports') },
  ];

  const activation = data.settings.activation_ts;
  const trackingText =
    activation === null
      ? H.manualOnly
      : dayKeyOf(activation) === dayKeyOf(now)
        ? H.trackingStarted(`today at ${formatTimeIST(activation)}`)
        : H.trackingStarted(`on ${formatDayMonth(...ymd(activation))}`);

  return (
    <View style={[styles.root, { backgroundColor: t.c.canvas }]}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 6 }]}
        showsVerticalScrollIndicator={false}
        testID="home"
      >
        {/* Header */}
        <View style={styles.between}>
          <View style={styles.rowGap12}>
            <Pressable
              testID="home-avatar"
              onPress={() => router.push('/profile')}
              onLongPress={__DEV__ ? () => router.push('/start') : undefined}
              accessibilityRole="button"
              accessibilityLabel={H.profile}
              style={[styles.avatar, { backgroundColor: t.c.brand }]}
            >
              <Icon name="user" size={22} color="onBrand" />
            </Pressable>
            <View>
              <AppText variant="caption" color="sub" style={{ fontSize: 13 }}>
                {H.greeting(greetingIST(now))}
              </AppText>
              <AppText variant="section" style={{ fontSize: 18 }}>
                {data.settings.profile_name.trim() || H.you}
              </AppText>
            </View>
          </View>
          <View style={styles.row}>
            <Pressable
              testID="home-eye"
              onPress={toggleMasked}
              accessibilityRole="button"
              accessibilityLabel={masked ? H.unmask : H.mask}
              style={[styles.iconBtn, masked && { backgroundColor: t.c.brandSoft }]}
            >
              <Icon name={masked ? 'eyeOff' : 'eye'} size={22} color={masked ? 'link' : 'ink'} />
            </Pressable>
            <Pressable
              testID="home-mode"
              onPress={() => setMode(t.scheme === 'day' ? 'dark' : 'day')}
              accessibilityRole="button"
              accessibilityLabel={t.scheme === 'day' ? H.dark : H.day}
              style={styles.iconBtn}
            >
              <Icon name={t.scheme === 'day' ? 'moon' : 'sun'} size={22} />
            </Pressable>
            <Pressable
              testID="home-bell"
              onPress={() => goLedger({ review: data.review > 0 })}
              accessibilityRole="button"
              accessibilityLabel={H.alerts}
              style={styles.iconBtn}
            >
              <Icon name="bell" size={22} />
              {data.review > 0 ? (
                <View
                  style={[styles.bellBadge, { backgroundColor: t.c.exp, borderColor: t.c.canvas }]}
                >
                  <AppText variant="micro" style={{ color: HERO.badgeInk, letterSpacing: 0 }}>
                    {data.review > 99 ? '99+' : String(data.review)}
                  </AppText>
                </View>
              ) : null}
            </Pressable>
          </View>
        </View>

        {/* Hero */}
        <View
          style={[styles.hero, { backgroundColor: t.c.brand, boxShadow: HERO.shadow }]}
          testID="home-hero"
        >
          <Pattern kind="hero" />
          <View style={styles.heroInner}>
            <View style={styles.between}>
              <AppText variant="caption" style={{ color: ON_PATTERN.ink, opacity: 0.9 }}>
                {H.net(monthLabel(month))}
              </AppText>
              <Pressable
                testID="home-month"
                onPress={() => setMonthOpen(true)}
                accessibilityRole="button"
                style={[styles.monthPill, { backgroundColor: HERO.pill }]}
              >
                <AppText variant="caption" style={{ color: ON_PATTERN.ink }}>
                  {monthLabel(month)}
                </AppText>
                <Icon name="chevD" size={14} color={{ raw: ON_PATTERN.ink }} />
              </Pressable>
            </View>
            <Money
              paise={data.summary.net}
              variant="hero"
              sign="auto"
              style={{ color: ON_PATTERN.ink, marginTop: 6 }}
              testID="home-net"
            />
            <View style={styles.heroBoxes}>
              <HeroBox
                label={H.income}
                money={
                  <Money
                    paise={data.summary.income}
                    kind="inc"
                    weight="semibold"
                    style={{ color: HERO.inc, fontSize: 16 }}
                  />
                }
                sub={
                  data.summary.income === 0
                    ? H.noCredits
                    : H.inclExtra(formatINR(data.summary.extra, { masked }))
                }
              />
              <HeroBox
                label={H.spent}
                money={
                  <Money
                    paise={data.summary.spent}
                    kind="exp"
                    weight="semibold"
                    style={{ color: HERO.exp, fontSize: 16 }}
                  />
                }
                sub={H.allSpend}
              />
            </View>
          </View>
        </View>

        {/* Quick actions */}
        <View style={[styles.between, { marginTop: 20 }]}>
          {quick.map((q) => (
            <Pressable
              key={q.id}
              testID={`home-qa-${q.id}`}
              onPress={q.onPress}
              accessibilityRole="button"
              style={styles.qa}
            >
              <View
                style={[
                  styles.qaIcon,
                  { backgroundColor: t.c.surface, borderColor: t.c.border },
                  shadowStyle(t.c.shadow),
                ]}
              >
                <Icon name={q.icon} size={22} />
              </View>
              <AppText variant="caption" color="sub" align="center">
                {q.label}
              </AppText>
            </Pressable>
          ))}
        </View>

        {/* 2D backup reminder */}
        {data.nudge.show ? (
          <Card style={[styles.nudge, { borderColor: t.c.brand }]} testID="home-backup-nudge">
            <Pressable
              onPress={() => snooze(SNOOZE_DISMISS_DAYS)}
              accessibilityRole="button"
              accessibilityLabel={copy.backupNudge.dismiss}
              style={styles.nudgeX}
              testID="home-nudge-x"
            >
              <Icon name="x" size={18} color="muted" />
            </Pressable>
            <View style={[styles.rowGap12, { alignItems: 'flex-start', paddingRight: 28 }]}>
              <Tile icon="key" size={40} iconSize={20} radius={12} />
              <View style={[styles.flex1, { gap: 3 }]}>
                <AppText weight="semibold">
                  {data.nudge.days === null
                    ? copy.backupNudge.never
                    : copy.backupNudge.days(data.nudge.days)}
                </AppText>
                <AppText variant="caption" weight="regular" color="sub">
                  {copy.backupNudge.body}
                </AppText>
              </View>
            </View>
            <View style={[styles.nudgeSince, { backgroundColor: t.c.subtle }]}>
              <Icon name="list" size={14} color="sub" />
              <AppText variant="caption" color="sub">
                {copy.backupNudge.since(
                  data.sinceBackup,
                  data.settings.last_backup_ts === null ? null : formatDate(data.settings.last_backup_ts),
                )}
              </AppText>
            </View>
            <View style={styles.rowGap8}>
              <Button
                label={copy.backupNudge.go}
                icon="key"
                onPress={() => router.push('/reports')}
                style={styles.flex1}
                testID="home-nudge-go"
              />
              <Button
                label={copy.backupNudge.later}
                variant="secondary"
                onPress={() => snooze(SNOOZE_LATER_DAYS)}
                style={styles.flex1}
                testID="home-nudge-later"
              />
            </View>
          </Card>
        ) : null}

        {/* Borrowed due */}
        <Pressable
          onPress={() => router.navigate('/borrowed')}
          accessibilityRole="button"
          testID="home-borrowed"
        >
          <Card style={[styles.borrowed, { borderColor: t.c.warn }]}>
            <Tile icon="hour" size={40} iconSize={20} bg="warnSoft" fg="warn" radius={12} />
            <View style={styles.flex1}>
              <AppText variant="caption" color="sub">
                {H.borrowedDue}
              </AppText>
              <View style={[styles.row, { gap: 8, flexWrap: 'wrap' }]}>
                <Money
                  paise={data.borrowed.total}
                  variant="title"
                  weight="bold"
                  style={{ fontSize: 20 }}
                />
                {data.borrowed.total === 0 ? (
                  <AppText variant="caption" color="muted">
                    {H.nothingBorrowed}
                  </AppText>
                ) : data.borrowed.dueThisMonth > 0 ? (
                  <Badge
                    label={H.dueThisMonth(formatINR(data.borrowed.dueThisMonth, { masked }))}
                    tone="warn"
                  />
                ) : null}
              </View>
            </View>
            <Icon name="chevR" size={20} color="muted" />
          </Card>
        </Pressable>

        {/* Review or tracking info */}
        {data.review > 0 ? (
          <View style={[styles.info, { backgroundColor: t.c.brandSoft }]} testID="home-review">
            <Icon name="bell" size={20} color="link" />
            <AppText style={styles.flex1}>{H.review(data.review)}</AppText>
            <Pressable
              onPress={() => goLedger({ review: true })}
              accessibilityRole="button"
              style={[styles.reviewBtn, { backgroundColor: t.c.brand }]}
            >
              <AppText variant="caption" weight="semibold" color="onBrand">
                {H.reviewBtn}
              </AppText>
            </Pressable>
          </View>
        ) : empty ? (
          <View style={[styles.info, { backgroundColor: t.c.brandSoft }]}>
            <Icon name="calCheck" size={20} color="link" />
            <AppText style={styles.flex1}>{trackingText}</AppText>
          </View>
        ) : null}

        {/* My cards */}
        <View style={[styles.between, styles.sectionHead]}>
          <AppText variant="section">{H.myCards}</AppText>
          <Pressable
            onPress={() => router.navigate('/accounts')}
            accessibilityRole="button"
            hitSlop={10}
          >
            <AppText variant="caption" color="link" style={{ fontSize: 13 }}>
              {H.manage}
            </AppText>
          </Pressable>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.cards}
          style={styles.cardsScroll}
        >
          {cards.map((c) => {
            const stmt = c.statementDay;
            const cycle = stmt ? cardCycle(stmt, c.dueDay ?? stmt, now) : null;
            const range = cycle ?? monthRange(monthKeyOf(now));
            const used = cardUnbilled(data.cycleRows, c.id, range.start, range.end);
            const due =
              cycle && c.dueDay ? H.due(formatDayMonth(cycle.due.y, cycle.due.m, cycle.due.d)) : '';
            return (
              <HomeCard
                art={cards.indexOf(c) % 2 === 0 ? 'pattern' : 'gradient'}
                key={c.id}
                nickname={c.nickname}
                last4={c.last4 ?? ''}
                used={used}
                limit={c.creditLimit}
                due={due}
              />
            );
          })}
          {banks.map((b) => {
            const flow = bankFlow(data.rows, b.id);
            return (
              <BankCard
                key={b.id}
                nickname={b.nickname}
                last4={b.last4 ?? ''}
                inP={flow.in}
                out={flow.out}
              />
            );
          })}
          <Pressable
            onPress={() => {
              useAccountsUi.getState().requestAdd('card');
              router.navigate('/accounts');
            }}
            accessibilityRole="button"
            style={[styles.addCard, { borderColor: t.c.strong }]}
          >
            <Icon name="plus" size={24} color="sub" />
            <AppText variant="caption" color="sub">
              {H.addCard}
            </AppText>
          </Pressable>
        </ScrollView>

        {/* Insight */}
        {insight ? (
          <View style={[styles.insight, { backgroundColor: t.c.insBg }]} testID="home-insight">
            <Icon name="spark" size={20} color="insAc" />
            <InsightText
              parts={H.insight(
                insight.percent,
                insight.direction,
                insight.name,
                monthName(shiftMonth(month, -1)),
              )}
            />
          </View>
        ) : null}

        {/* Spending by category */}
        <Card style={styles.catCard}>
          <AppText variant="section">{H.byCategory}</AppText>
          <Segmented<SpendScope>
            testID="home-scope"
            value={scope}
            onChange={setScope}
            items={[
              { value: 'all', label: H.scopeAll },
              { value: 'bank', label: H.scopeBank },
              { value: 'card', label: H.scopeCard },
            ]}
          />
          <Donut
            segments={byCat.map((c) => ({ value: c.paise, slot: c.colorSlot }))}
            total={scopeTotal}
            caption={H.spentIn(monthLabel(month).split(' ')[0] ?? '')}
          />
          {byCat.length === 0 ? (
            <AppText color="sub" align="center">
              {H.noExpenses}
            </AppText>
          ) : (
            <View>
              {byCat.map((c) => (
                <Pressable
                  key={c.categoryId}
                  testID={`home-cat-${c.categoryId}`}
                  onPress={() =>
                    goLedger(c.categoryId > 0 ? { categoryId: c.categoryId } : { type: 'debit' })
                  }
                  accessibilityRole="button"
                  style={styles.catRow}
                >
                  <View
                    style={[styles.dot, { backgroundColor: slotColor(t.chart, c.colorSlot) }]}
                  />
                  <AppText style={styles.flex1} numberOfLines={1}>
                    {c.name}
                  </AppText>
                  <AppText variant="caption" color="sub">
                    {percentOf(c.paise, scopeTotal)}%
                  </AppText>
                  <View style={styles.catAmt}>
                    <Money paise={c.paise} variant="body" sign="none" />
                  </View>
                </Pressable>
              ))}
              <AppText variant="caption" color="muted" align="center" style={{ marginTop: 8 }}>
                {H.tapSlice}
              </AppText>
            </View>
          )}
        </Card>

        {/* Recent transactions */}
        <View style={[styles.between, styles.sectionHead, { marginBottom: 10 }]}>
          <AppText variant="section">{H.recent}</AppText>
          <Pressable
            onPress={() => goLedger()}
            accessibilityRole="button"
            hitSlop={10}
            style={styles.row}
          >
            <AppText variant="caption" color="link" style={{ fontSize: 13 }}>
              {H.seeAll}
            </AppText>
            <Icon name="arrowR" size={16} color="link" />
          </Pressable>
        </View>
        <Card style={styles.recent}>
          {data.recent.length === 0 ? (
            <View style={styles.emptyTx}>
              <Tile icon="inbox" size={48} iconSize={24} bg="subtle" fg="muted" />
              <AppText variant="bodyStrong" weight="semibold">
                {H.noTx}
              </AppText>
              <AppText color="sub" align="center">
                {H.noTxBody}
              </AppText>
              <Button
                label={H.addFirst}
                icon="plus"
                onPress={() => showAdd('exp')}
                testID="home-add-first"
              />
            </View>
          ) : (
            data.recent.map((r, i) => (
              <TxRow key={r.id} row={r} divider={i > 0} onPress={() => goLedger()} />
            ))
          )}
        </Card>
      </ScrollView>

      <OptionSheet
        open={monthOpen}
        title={H.pickMonth}
        value={month}
        onPick={setMonth}
        onClose={() => setMonthOpen(false)}
        options={recentMonths(now, 12).map((k) => ({ value: k, label: monthLabel(k) }))}
        testID="home-month-sheet"
      />
    </View>
  );
}

function InsightText({ parts }: { parts: readonly [string, string, string] }) {
  const t = useTheme();
  return (
    <AppText style={[styles.flex1, { color: t.c.insInk }]}>
      {parts[0]}
      <AppText weight="semibold" style={{ color: t.c.insAc }}>
        {parts[1]}
      </AppText>
      {parts[2]}
    </AppText>
  );
}

function ymd(ts: number): [number, number, number] {
  const k = dayKeyOf(ts).split('-').map(Number);
  return [k[0] ?? 0, k[1] ?? 1, k[2] ?? 1];
}

function HeroBox({ label, money, sub }: { label: string; money: React.ReactNode; sub: string }) {
  return (
    <View style={[styles.heroBox, { backgroundColor: HERO.glass }]}>
      <AppText variant="caption" weight="regular" style={{ color: ON_PATTERN.ink, opacity: 0.75 }}>
        {label}
      </AppText>
      {money}
      <AppText
        numberOfLines={1}
        style={{ color: ON_PATTERN.ink, opacity: 0.7, fontSize: 10.5, lineHeight: 14 }}
      >
        {sub}
      </AppText>
    </View>
  );
}

function HomeCard({
  nickname,
  last4,
  used,
  limit,
  due,
  art,
}: {
  art: CardArtKind;
  nickname: string;
  last4: string;
  used: number;
  limit: number | null;
  due: string;
}) {
  const ink = useCardInk(art);
  const pct = Math.min(1, utilisation(used, limit));
  return (
    <CardArt
      nickname={nickname}
      last4={last4}
      art={art}
      height={164}
      style={styles.cardArt}
      footer={
        <View>
          <View style={styles.between}>
            <View style={[styles.row, { gap: 4 }]}>
              <Money
                paise={used}
                sign="none"
                variant="caption"
                style={{ color: ink, fontSize: 11 }}
              />
              {limit ? (
                <>
                  <AppText style={[styles.cardSmall, { color: ink }]}>{copy.home.of}</AppText>
                  <Money
                    paise={limit}
                    sign="none"
                    variant="caption"
                    style={{ color: ink, fontSize: 11 }}
                  />
                </>
              ) : null}
            </View>
            {due ? <AppText style={[styles.cardSmall, { color: ink }]}>{due}</AppText> : null}
          </View>
          <View style={[styles.bar, { backgroundColor: withAlpha(ink, 0.2) }]}>
            <View
              style={[styles.barFill, { width: `${Math.round(pct * 100)}%`, backgroundColor: ink }]}
            />
          </View>
        </View>
      }
    />
  );
}

function BankCard({
  nickname,
  last4,
  inP,
  out,
}: {
  nickname: string;
  last4: string;
  inP: number;
  out: number;
}) {
  const t = useTheme();
  const c = BANK_CARD[t.name];
  return (
    <View style={[styles.cardArt, styles.bankCard]}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <LinearGradient id="bankg" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={c.from} />
            <Stop offset="1" stopColor={c.to} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#bankg)" />
      </Svg>
      <View style={styles.between}>
        <AppText
          weight="semibold"
          numberOfLines={1}
          style={{ color: c.ink, fontSize: 14, flexShrink: 1 }}
        >
          {nickname}
        </AppText>
        <AppText variant="caption" style={{ color: c.ink, opacity: 0.75 }}>
          {copy.home.savings}
        </AppText>
      </View>
      <AppText style={[styles.bankDigits, { color: c.ink }]}>{`•••• ${last4}`}</AppText>
      <View style={[styles.between, { marginTop: 'auto' }]}>
        <View style={[styles.row, { gap: 4 }]}>
          <AppText style={[styles.cardSmall, { color: c.ink }]}>{copy.home.inLabel}</AppText>
          <Money paise={inP} kind="inc" variant="caption" style={{ color: c.ink, fontSize: 11 }} />
        </View>
        <View style={[styles.row, { gap: 4 }]}>
          <AppText style={[styles.cardSmall, { color: c.ink }]}>{copy.home.outLabel}</AppText>
          <Money paise={out} kind="exp" variant="caption" style={{ color: c.ink, fontSize: 11 }} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: SCREEN_PAD, paddingBottom: 130 },
  row: { flexDirection: 'row', alignItems: 'center' },
  rowGap12: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowGap8: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nudge: { marginTop: 20, padding: 16, gap: 12, borderWidth: 1.5 },
  nudgeX: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  nudgeSince: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  flex1: { flex: 1 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellBadge: {
    position: 'absolute',
    top: 5,
    right: 4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  hero: { height: 206, borderRadius: 26, overflow: 'hidden', marginTop: 14 },
  heroInner: { flex: 1, padding: 20 },
  monthPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: RADIUS.pill,
  },
  heroBoxes: { flexDirection: 'row', gap: 10, marginTop: 'auto' },
  heroBox: { flex: 1, borderRadius: 14, paddingVertical: 9, paddingHorizontal: 12 },
  qa: { width: 76, alignItems: 'center', gap: 6 },
  qaIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  borrowed: {
    marginTop: 20,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1.5,
  },
  info: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 14,
  },
  reviewBtn: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: RADIUS.pill,
    justifyContent: 'center',
  },
  sectionHead: { marginTop: 24, marginBottom: 12, marginHorizontal: 2 },
  cardsScroll: { marginHorizontal: -SCREEN_PAD },
  cards: { gap: 12, paddingHorizontal: SCREEN_PAD, paddingBottom: 18 },
  cardArt: { width: 272, height: 164 },
  cardSmall: { fontSize: 11, lineHeight: 14, opacity: 0.9 },
  bar: { height: 4, borderRadius: 2, marginTop: 5, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 2 },
  bankCard: {
    borderRadius: RADIUS.cardArt,
    overflow: 'hidden',
    paddingVertical: 16,
    paddingHorizontal: 18,
  },
  bankDigits: { fontSize: 15, letterSpacing: 2.1, marginTop: 42, fontWeight: '500' },
  addCard: {
    width: 120,
    height: 164,
    borderRadius: RADIUS.cardArt,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  insight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
  },
  catCard: { marginTop: 20, padding: 16, gap: 16 },
  catRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  catAmt: { width: 84, alignItems: 'flex-end' },
  recent: { paddingVertical: 4, paddingHorizontal: 14 },
  emptyTx: { alignItems: 'center', gap: 12, paddingVertical: 20, paddingHorizontal: 4 },
});
