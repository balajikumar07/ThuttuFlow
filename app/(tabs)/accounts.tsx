/**
 * Screen 6: Accounts, cards and monthly limits (brief Screen 6, §7.6–7.7).
 * Bank flows include transfers (the money did move) but say clearly they are not spending.
 * Card cycles always use the current cycle; the month selector drives flows and limits.
 */
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  AppText,
  Badge,
  Button,
  Card,
  CardArt,
  Icon,
  Money,
  Tile,
  type IconName,
} from '@/components';
import { AccountSheet, type EditableAccount } from '@/components/accounts/AccountSheet';
import { BillSheet } from '@/components/accounts/BillSheet';
import { LimitsSheet } from '@/components/accounts/LimitsSheet';
import { useCardInk, type CardArtKind } from '@/components/CardArt';
import { OptionSheet } from '@/components/OptionSheet';
import { copy } from '@/copy';
import { useDb } from '@/db/DbProvider';
import { getBudgets } from '@/db/queries/accounts';
import { listAccounts, listCategories, loadRows } from '@/db/queries/ledger';
import { bankFlowFor, cardUsage, limitRows, type UsageTone } from '@/domain/accounts';
import {
  cardCycle,
  formatDayMonth,
  monthKeyOf,
  monthLabel,
  monthRange,
  recentMonths,
  shiftMonth,
  type MonthKey,
} from '@/domain/dates';
import { cardUnbilled, spendByCategory } from '@/domain/home';
import { formatINR, type Paise } from '@/domain/money';
import { useAccountsUi } from '@/state/accountsStore';
import { useDataStore } from '@/state/dataStore';
import { useLedgerStore } from '@/state/ledgerStore';
import { useUiStore } from '@/state/uiStore';
import {
  CARD_ART_SHADOW,
  LIMIT_OK,
  RADIUS,
  SCREEN_PAD,
  slotColor,
  useTheme,
  withAlpha,
} from '@/theme';
import { isIconName } from '@/components/iconNames';

const A = copy.accounts;

type Acc = ReturnType<typeof listAccounts>[number];

/** Pattern for the 1st, 3rd… card, gradient for the 2nd, 4th… (as in the design). */
export function artFor(index: number): CardArtKind {
  return index % 2 === 0 ? 'pattern' : 'gradient';
}

function cycleOf(c: Acc, now: number) {
  if (!c.statementDay) return null;
  return cardCycle(c.statementDay, c.dueDay ?? c.statementDay, now);
}

export default function Accounts() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { db } = useDb();
  const version = useDataStore((s) => s.version);
  const masked = useUiStore((s) => s.masked);
  const toggleMasked = useUiStore((s) => s.toggleMasked);
  const openLedger = useLedgerStore((s) => s.open);
  const [now] = useState(() => Date.now());
  const [month, setMonth] = useState<MonthKey>(() => monthKeyOf(now));
  const [monthOpen, setMonthOpen] = useState(false);
  const [sheet, setSheet] = useState<{
    account: EditableAccount | null;
    type: 'bank' | 'card';
  } | null>(null);
  const [billFor, setBillFor] = useState<number | null>(null);
  const [limitsOpen, setLimitsOpen] = useState(false);

  // Home → "Add card" / "Manage" can ask for the add sheet.
  useFocusEffect(
    useCallback(() => {
      const pending = useAccountsUi.getState().pendingAdd;
      if (pending) {
        useAccountsUi.getState().consume();
        setSheet({ account: null, type: pending });
      }
    }, []),
  );

  const data = useMemo(() => {
    void version;
    const accounts = listAccounts(db);
    const rows = loadRows(db, monthRange(month));
    const cycleRows = loadRows(db, {
      start: monthRange(shiftMonth(monthKeyOf(now), -2)).start,
      end: now + 1,
    });
    const banks = accounts.filter((a) => a.type === 'bank');
    const cards = accounts.filter((a) => a.type === 'card');
    const flows = new Map(banks.map((b) => [b.id, bankFlowFor(rows, b.id)]));
    const cardInfo = new Map(
      cards.map((c) => {
        const cycle = cycleOf(c, now);
        const range = cycle ?? monthRange(monthKeyOf(now));
        return [c.id, { cycle, unbilled: cardUnbilled(cycleRows, c.id, range.start, range.end) }];
      }),
    );
    const spent = new Map(spendByCategory(rows, 'all').map((c) => [c.categoryId, c.paise]));
    const limits = limitRows(
      listCategories(db).filter((c) => c.kind === 'expense'),
      getBudgets(db),
      spent,
    );
    let moneyIn = 0;
    let moneyOut = 0;
    for (const f of flows.values()) {
      moneyIn += f.inflow;
      moneyOut += f.outflow;
    }
    const dues = [...cardInfo.values()].reduce((s, c) => s + c.unbilled, 0);
    return { banks, cards, flows, cardInfo, spent, limits, moneyIn, moneyOut, dues };
  }, [db, month, now, version]);

  const toLedger = (accountId: number) => {
    openLedger(month, { accountId });
    router.navigate('/ledger');
  };

  const billCard = data.cards.find((c) => c.id === billFor);
  const billInfo = billCard ? data.cardInfo.get(billCard.id) : undefined;

  return (
    <View style={[styles.root, { backgroundColor: t.c.canvas }]}>
      <ScrollView
        testID="accounts"
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 4 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.between}>
          <AppText variant="title">{A.title}</AppText>
          <View style={[styles.row, { gap: 4 }]}>
            <Pressable
              testID="accounts-eye"
              onPress={toggleMasked}
              accessibilityRole="button"
              accessibilityLabel={masked ? copy.home.unmask : copy.home.mask}
              style={[styles.iconBtn, masked && { backgroundColor: t.c.brandSoft }]}
            >
              <Icon name={masked ? 'eyeOff' : 'eye'} size={22} color={masked ? 'link' : 'ink'} />
            </Pressable>
            <Pressable
              testID="accounts-month"
              onPress={() => setMonthOpen(true)}
              accessibilityRole="button"
              style={[styles.monthPill, { backgroundColor: t.c.surface, borderColor: t.c.border }]}
            >
              <AppText variant="caption">{monthLabel(month)}</AppText>
              <Icon name="chevD" size={14} />
            </Pressable>
          </View>
        </View>

        <Card style={styles.summary}>
          <SummaryCell label={A.moneyIn}>
            <Money
              paise={data.moneyIn}
              kind="inc"
              weight="bold"
              style={styles.sumValue}
              testID="acc-in"
            />
          </SummaryCell>
          <SummaryCell label={A.moneyOut} divider>
            <Money
              paise={data.moneyOut}
              kind="exp"
              weight="bold"
              style={styles.sumValue}
              testID="acc-out"
            />
          </SummaryCell>
          <SummaryCell label={A.cardDues} divider>
            <Money
              paise={data.dues}
              sign="none"
              weight="bold"
              style={masked ? styles.sumValue : { ...styles.sumValue, color: t.c.warn }}
              testID="acc-dues"
            />
          </SummaryCell>
        </Card>

        <SectionHead
          title={A.banks}
          link={A.add}
          icon="plus"
          onPress={() => setSheet({ account: null, type: 'bank' })}
          testID="accounts-add-bank"
        />
        {data.banks.length === 0 ? (
          <AppText color="sub" style={styles.emptyLine}>
            {A.noBanks}
          </AppText>
        ) : null}
        {data.banks.map((b) => {
          const f = data.flows.get(b.id)!;
          return (
            <Card key={b.id} style={styles.bankCard}>
              <Pressable
                onPress={() => setSheet({ account: b, type: 'bank' })}
                accessibilityRole="button"
                accessibilityLabel={`${A.editAccount}: ${b.nickname}`}
                style={styles.rowGap12}
                testID={`bank-${b.id}`}
              >
                <Tile icon="bank" size={42} iconSize={20} bg="brandSoft" fg="link" radius={12} />
                <View style={styles.flex1}>
                  <AppText variant="bodyStrong" weight="semibold" numberOfLines={1}>
                    {b.nickname}
                  </AppText>
                  <AppText variant="caption" weight="regular" color="sub">
                    {`${b.bankName ? `${b.bankName} ` : ''}•••• ${b.last4 ?? ''}`}
                  </AppText>
                </View>
                <View
                  style={[
                    styles.smsPill,
                    { backgroundColor: b.smsTracking ? t.c.incSoft : t.c.subtle },
                  ]}
                >
                  <View
                    style={[styles.smsDot, { backgroundColor: b.smsTracking ? t.c.inc : t.c.sub }]}
                  />
                  <AppText variant="caption" color={b.smsTracking ? 'inc' : 'sub'}>
                    {b.smsTracking ? A.smsActive : A.smsPaused}
                  </AppText>
                </View>
              </Pressable>
              <View style={styles.cells}>
                <FlowCell label={A.inflow}>
                  <Money paise={f.inflow} kind="inc" weight="semibold" variant="body" />
                </FlowCell>
                <FlowCell label={A.outflow}>
                  <Money paise={f.outflow} kind="exp" weight="semibold" variant="body" />
                </FlowCell>
                <FlowCell label={A.netFlow}>
                  <Money
                    paise={f.net}
                    sign={f.net >= 0 ? 'plus' : 'auto'}
                    weight="semibold"
                    variant="body"
                  />
                </FlowCell>
              </View>
              {f.transfersOut > 0 ? (
                <View style={styles.rowGap6}>
                  <Icon name="swap" size={14} color="muted" />
                  <AppText variant="caption" weight="regular" color="muted" style={styles.flex1}>
                    {A.movedOut(formatINR(f.transfersOut, { masked }))}
                  </AppText>
                </View>
              ) : null}
              <Pressable
                onPress={() => toLedger(b.id)}
                accessibilityRole="button"
                style={[styles.ledgerLink, { borderTopColor: t.c.border }]}
                testID={`bank-ledger-${b.id}`}
              >
                <AppText variant="caption" color="link" style={{ fontSize: 13 }}>
                  {A.viewInLedger(`${b.bankName ?? b.nickname} •••• ${b.last4 ?? ''}`)}
                </AppText>
                <Icon name="arrowR" size={16} color="link" />
              </Pressable>
            </Card>
          );
        })}

        <SectionHead
          title={A.cards}
          link={A.add}
          icon="plus"
          onPress={() => setSheet({ account: null, type: 'card' })}
          testID="accounts-add-card"
        />
        {data.cards.length === 0 ? (
          <AppText color="sub" style={styles.emptyLine}>
            {A.noCards}
          </AppText>
        ) : null}
        {data.cards.map((c, i) => {
          const info = data.cardInfo.get(c.id)!;
          return (
            <CreditCard
              key={c.id}
              card={c}
              art={artFor(i)}
              unbilled={info.unbilled}
              cycle={info.cycle}
              onEdit={() => setSheet({ account: c, type: 'card' })}
              onBill={() => setBillFor(c.id)}
            />
          );
        })}

        <SectionHead
          title={A.limits}
          link={A.edit}
          icon="pencil"
          onPress={() => setLimitsOpen(true)}
          testID="accounts-edit-limits"
        />
        <Card style={styles.limits}>
          {data.limits.length === 0 ? (
            <AppText color="sub">{A.noLimits}</AppText>
          ) : (
            data.limits.map((l) => <LimitRowView key={l.categoryId} row={l} />)
          )}
          <View style={[styles.legend, { borderTopColor: t.c.border }]}>
            {(
              [
                [LIMIT_OK[t.name][t.scheme], A.legendOk],
                [t.c.warn, A.legendWarn],
                [t.c.exp, A.legendExp],
              ] as const
            ).map(([color, label]) => (
              <View key={label} style={styles.rowGap6}>
                <View style={[styles.legendDot, { backgroundColor: color }]} />
                <AppText variant="caption" weight="regular" color="muted">
                  {label}
                </AppText>
              </View>
            ))}
          </View>
        </Card>
      </ScrollView>

      <OptionSheet
        open={monthOpen}
        title={A.pickMonth}
        value={month}
        onPick={setMonth}
        onClose={() => setMonthOpen(false)}
        options={recentMonths(now, 12).map((k) => ({ value: k, label: monthLabel(k) }))}
      />
      <AccountSheet
        open={sheet !== null}
        account={sheet?.account ?? null}
        defaultType={sheet?.type ?? 'bank'}
        art={artFor(data.cards.length)}
        onClose={() => setSheet(null)}
      />
      <BillSheet
        card={
          billCard && billInfo
            ? {
                ...billCard,
                unbilled: billInfo.unbilled,
                dueLabel:
                  billInfo.cycle && billCard.dueDay
                    ? formatDayMonth(
                        billInfo.cycle.due.y,
                        billInfo.cycle.due.m,
                        billInfo.cycle.due.d,
                      )
                    : '',
              }
            : null
        }
        banks={data.banks}
        onClose={() => setBillFor(null)}
      />
      <LimitsSheet open={limitsOpen} spent={data.spent} onClose={() => setLimitsOpen(false)} />
    </View>
  );
}

function SummaryCell({
  label,
  children,
  divider,
}: {
  label: string;
  children: React.ReactNode;
  divider?: boolean;
}) {
  const t = useTheme();
  return (
    <View style={[styles.sumCell, divider && { borderLeftWidth: 1, borderLeftColor: t.c.border }]}>
      <AppText variant="caption" weight="regular" color="sub">
        {label}
      </AppText>
      {children}
    </View>
  );
}

function FlowCell({ label, children }: { label: string; children: React.ReactNode }) {
  const t = useTheme();
  return (
    <View style={[styles.flowCell, { backgroundColor: t.c.subtle }]}>
      <AppText color="sub" style={{ fontSize: 11, lineHeight: 14 }}>
        {label}
      </AppText>
      {children}
    </View>
  );
}

function SectionHead({
  title,
  link,
  icon,
  onPress,
  testID,
}: {
  title: string;
  link: string;
  icon: IconName;
  onPress: () => void;
  testID: string;
}) {
  return (
    <View style={[styles.between, styles.sectionHead]}>
      <AppText variant="section">{title}</AppText>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        hitSlop={10}
        style={styles.rowGap4}
        testID={testID}
      >
        <Icon name={icon} size={icon === 'plus' ? 16 : 14} color="link" />
        <AppText variant="caption" weight="semibold" color="link" style={{ fontSize: 13 }}>
          {link}
        </AppText>
      </Pressable>
    </View>
  );
}

function toneColor(t: ReturnType<typeof useTheme>, tone: UsageTone): string {
  return tone === 'exp' ? t.c.exp : tone === 'warn' ? t.c.warn : LIMIT_OK[t.name][t.scheme];
}

function CreditCard({
  card,
  art,
  unbilled,
  cycle,
  onEdit,
  onBill,
}: {
  card: Acc;
  art: CardArtKind;
  unbilled: Paise;
  cycle: ReturnType<typeof cycleOf>;
  onEdit: () => void;
  onBill: () => void;
}) {
  const t = useTheme();
  const ink = useCardInk(art);
  const u = cardUsage(unbilled, card.creditLimit);
  const color = toneColor(t, u.tone);
  const first = cycle ? ymd(cycle.previousStatement, 1) : null;
  const cycleText =
    cycle && first
      ? `${formatDayMonth(first.y, first.m, first.d)} – ${formatDayMonth(cycle.statement.y, cycle.statement.m, cycle.statement.d)}`
      : '';
  return (
    <Card style={styles.creditCard} testID={`card-${card.id}`}>
      <Pressable
        onPress={onEdit}
        accessibilityRole="button"
        accessibilityLabel={`${A.editAccount}: ${card.nickname}`}
      >
        <CardArt
          nickname={card.nickname}
          last4={card.last4 ?? ''}
          art={art}
          brand={card.bankName ?? undefined}
          height={180}
          style={{ boxShadow: CARD_ART_SHADOW }}
          footer={
            <View style={[styles.between, { alignItems: 'flex-end' }]}>
              <View>
                <AppText style={[styles.small, { color: ink }]}>{A.unbilled}</AppText>
                <Money
                  paise={unbilled}
                  sign="none"
                  weight="bold"
                  style={{ color: ink, fontSize: 22, lineHeight: 28 }}
                />
              </View>
              {cycleText ? (
                <AppText style={[styles.small, { color: ink, textAlign: 'right' }]}>
                  {`${A.cycle}\n${cycleText}`}
                </AppText>
              ) : null}
            </View>
          }
        />
      </Pressable>
      <View style={styles.usage}>
        {card.creditLimit ? (
          <>
            <View style={styles.between}>
              <AppText variant="caption" color="sub">
                {A.creditUsed}
              </AppText>
              <View style={styles.rowGap4}>
                <Money paise={unbilled} sign="none" variant="caption" />
                <AppText variant="caption" weight="regular" color="muted">
                  /
                </AppText>
                <Money paise={card.creditLimit} sign="none" variant="caption" />
                <AppText variant="caption" weight="regular" color="muted">
                  {A.ofLimit}
                </AppText>
              </View>
            </View>
            <View style={[styles.track, { backgroundColor: t.c.subtle }]}>
              <View
                style={[
                  styles.fill,
                  {
                    width: `${t.masked ? 0 : Math.min(100, Math.max(u.pct, 2))}%`,
                    backgroundColor: color,
                  },
                ]}
              />
            </View>
            <View style={styles.between}>
              <AppText
                variant="caption"
                weight="semibold"
                style={{ color: t.masked ? t.c.sub : color }}
              >
                {A.used(t.masked ? '••' : String(u.pct))}
              </AppText>
              <AppText variant="caption" weight="regular" color="muted">
                {A.available(formatINR(u.available, { masked: t.masked }))}
              </AppText>
            </View>
          </>
        ) : (
          <AppText variant="caption" color="muted">
            {A.noLimit}
          </AppText>
        )}
      </View>
      <View style={styles.pills}>
        {cycle ? (
          <View style={[styles.pill, { backgroundColor: t.c.subtle }]}>
            <Icon name="cal" size={14} color="sub" />
            <AppText variant="caption" color="sub">
              {A.billOn(formatDayMonth(cycle.statement.y, cycle.statement.m, cycle.statement.d))}
            </AppText>
          </View>
        ) : null}
        {cycle && card.dueDay ? (
          <View style={[styles.pill, { backgroundColor: t.c.warnSoft }]}>
            <Icon name="hour" size={14} color="warn" />
            <AppText variant="caption" color="warn">
              {A.due(formatDayMonth(cycle.due.y, cycle.due.m, cycle.due.d))}
            </AppText>
          </View>
        ) : null}
      </View>
      <Button
        label={A.logBill}
        icon="swap"
        variant="secondary"
        onPress={onBill}
        testID={`card-bill-${card.id}`}
      />
    </Card>
  );
}

/** The day after a statement date (start of the cycle), as y/m/d. */
function ymd(p: { y: number; m: number; d: number }, plusDays: number) {
  const dt = new Date(Date.UTC(p.y, p.m - 1, p.d + plusDays));
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}

function LimitRowView({ row }: { row: ReturnType<typeof limitRows>[number] }) {
  const t = useTheme();
  const color = toneColor(t, row.tone);
  const cat = slotColor(t.chart, row.colorSlot);
  const over = row.left < 0;
  return (
    <View style={{ gap: 6 }} testID={`limit-row-${row.categoryId}`}>
      <View style={styles.rowGap10}>
        <Tile
          icon={isIconName(row.icon) ? row.icon : 'more'}
          size={32}
          iconSize={16}
          bg={{ raw: withAlpha(cat, 0.13) }}
          fg={{ raw: cat }}
          radius={10}
        />
        <AppText weight="medium" style={styles.flex1} numberOfLines={1}>
          {row.name}
        </AppText>
        {over ? <Badge label={A.overLimit} tone="exp" /> : null}
        <AppText
          variant="caption"
          weight="bold"
          style={{ color: t.masked ? t.c.sub : color, minWidth: 36, textAlign: 'right' }}
        >
          {t.masked ? '••' : `${row.pct}%`}
        </AppText>
      </View>
      <View style={[styles.track, { backgroundColor: t.c.subtle, marginLeft: 42 }]}>
        <View
          style={[styles.fill, { width: `${Math.min(100, row.pct)}%`, backgroundColor: color }]}
        />
      </View>
      <View style={[styles.between, { marginLeft: 42 }]}>
        <AppText variant="caption" weight="regular" color="sub">
          {A.spentOf(
            formatINR(row.spent, { masked: t.masked }),
            formatINR(row.limit, { masked: t.masked }),
          )}
        </AppText>
        <AppText variant="caption" weight="regular" color={over ? 'exp' : 'muted'}>
          {over
            ? A.over(formatINR(-row.left, { masked: t.masked }))
            : A.left(formatINR(row.left, { masked: t.masked }))}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: SCREEN_PAD, paddingBottom: 130, gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center' },
  rowGap4: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rowGap6: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowGap10: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowGap12: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  flex1: { flex: 1 },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthPill: {
    height: 36,
    paddingHorizontal: 12,
    gap: 4,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  summary: { flexDirection: 'row', paddingVertical: 14, paddingHorizontal: 4 },
  sumCell: { flex: 1, alignItems: 'center', gap: 3 },
  sumValue: { fontSize: 16 },
  sectionHead: { marginTop: 8, marginBottom: -4, marginHorizontal: 2 },
  emptyLine: { paddingHorizontal: 2 },
  bankCard: { padding: 16, gap: 14 },
  smsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 26,
    paddingHorizontal: 10,
    borderRadius: RADIUS.pill,
  },
  smsDot: { width: 7, height: 7, borderRadius: 4 },
  cells: { flexDirection: 'row', gap: 8 },
  flowCell: { flex: 1, minWidth: 0, gap: 2, padding: 10, borderRadius: 12 },
  ledgerLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    borderTopWidth: 1,
  },
  creditCard: { paddingTop: 12, paddingHorizontal: 12, paddingBottom: 14, gap: 14 },
  small: { fontSize: 10.5, lineHeight: 14, opacity: 0.8 },
  usage: { gap: 6, paddingHorizontal: 4 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
  pills: { flexDirection: 'row', gap: 8, paddingHorizontal: 4, flexWrap: 'wrap' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 30,
    paddingHorizontal: 12,
    borderRadius: RADIUS.pill,
  },
  limits: { padding: 16, gap: 16 },
  legend: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 14,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
});
