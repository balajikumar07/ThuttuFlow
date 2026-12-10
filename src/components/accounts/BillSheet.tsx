/**
 * 6C: log a credit-card bill payment. Bank → card transfer (card_bill), never spending.
 * If the bank's debit SMS is already in, it is linked instead of adding a second row.
 */
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { copy } from '@/copy';
import { useDb } from '@/db/DbProvider';
import { findBillSms, saveBillPayment } from '@/db/queries/accounts';
import { entryDays } from '@/domain/addEntry';
import { billAmount, minimumDue, type BillChoice } from '@/domain/accounts';
import { formatDayMonth, formatTimeIST, istParts, nowMs } from '@/domain/dates';
import { accountLong, accountShort, type AccountRef } from '@/domain/ledger';
import { formatINR, type Paise } from '@/domain/money';
import { sanitizeLimit } from '@/domain/accountDraft';
import { useDataStore } from '@/state/dataStore';
import { useTheme } from '@/theme';

import { AppText } from '../AppText';
import { Badge } from '../Badge';
import { Button } from '../Button';
import { Chip } from '../Chip';
import { Icon } from '../Icon';
import { InfoBox } from '../InfoBox';
import { Input } from '../Input';
import { Money } from '../Money';
import { OptionSheet } from '../OptionSheet';
import { Sheet } from '../Sheet';
import { Tile } from '../Tile';
import { useToast } from '../Toast';

const B = copy.accounts.bill;

export interface BillSheetProps {
  card: (AccountRef & { unbilled: Paise; dueLabel: string }) | null;
  banks: readonly AccountRef[];
  onClose: () => void;
}

export function BillSheet({ card, banks, onClose }: BillSheetProps) {
  return (
    <Sheet open={card !== null} onClose={onClose} snapPoints={['90%']} testID="bill-sheet">
      {card ? <BillBody key={card.id} card={card} banks={banks} onClose={onClose} /> : null}
    </Sheet>
  );
}

export function BillBody({
  card,
  banks,
  onClose,
}: {
  card: AccountRef & { unbilled: Paise; dueLabel: string };
  banks: readonly AccountRef[];
  onClose: () => void;
}) {
  const t = useTheme();
  const { db } = useDb();
  const toast = useToast();
  const bump = useDataStore((s) => s.bump);
  const [now] = useState(() => Date.now());
  const days = useMemo(() => entryDays(now), [now]);
  const [fromId, setFromId] = useState<number | null>(banks[0]?.id ?? null);
  const [choice, setChoice] = useState<BillChoice>(card.unbilled > 0 ? 'full' : 'custom');
  const [custom, setCustom] = useState('');
  const [at, setAt] = useState(now);
  const [picker, setPicker] = useState<'from' | 'day' | null>(null);
  const [error, setError] = useState(false);

  const from = banks.find((b) => b.id === fromId);
  const amount = billAmount(choice, card.unbilled, custom);
  const match = from && amount ? findBillSms(db, from.id, amount, at) : null;

  const dayLabel = (offset: number, ts: number) => {
    if (offset === 0) return `${copy.add.today}, ${formatTimeIST(ts)}`;
    if (offset === 1) return copy.add.yesterday;
    const p = istParts(ts);
    return formatDayMonth(p.y, p.m, p.d);
  };
  const dayOffset = days.find((d) => d.at === at)?.offset ?? 0;

  const save = () => {
    if (!from || !amount) {
      setError(true);
      return;
    }
    saveBillPayment(
      db,
      { fromId: from.id, cardId: card.id, amount, at, linkTxId: match?.id ?? null },
      nowMs(),
    );
    bump();
    toast.show(B.saved(formatINR(amount)));
    onClose();
  };

  const opts: { key: BillChoice; label: string }[] = [
    { key: 'full', label: `${B.full} ${formatINR(card.unbilled, { masked: t.masked })}` },
    { key: 'min', label: `${B.min} ${formatINR(minimumDue(card.unbilled), { masked: t.masked })}` },
    { key: 'custom', label: B.custom },
  ];

  return (
    <View style={styles.body} testID="bill-form">
      <View style={styles.between}>
        <View style={styles.flex1}>
          <AppText variant="section">{B.title}</AppText>
          <AppText variant="caption" color="sub">
            {B.sub(accountLong(card), card.dueLabel)}
          </AppText>
        </View>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={copy.add.close}
          style={styles.close}
        >
          <Icon name="x" size={22} color="sub" />
        </Pressable>
      </View>

      {banks.length === 0 ? (
        <InfoBox icon="info">{B.noBank}</InfoBox>
      ) : (
        <>
          <View style={[styles.route, { borderColor: t.c.border, backgroundColor: t.c.surface }]}>
            <Pressable
              onPress={() => setPicker('from')}
              accessibilityRole="button"
              style={styles.routeRow}
              testID="bill-from"
            >
              <Tile icon="bank" size={38} iconSize={18} bg="brandSoft" fg="link" radius={10} />
              <View style={styles.flex1}>
                <AppText variant="caption" weight="regular" color="muted">
                  {B.from}
                </AppText>
                <AppText weight="semibold">{from ? accountLong(from) : copy.add.choose}</AppText>
              </View>
              <Icon name="chevD" size={18} color="muted" />
            </Pressable>
            <View style={styles.arrowRow}>
              <View style={[styles.line, { backgroundColor: t.c.border }]} />
              <View style={[styles.arrow, { backgroundColor: t.c.subtle }]}>
                <Icon name="down" size={14} color="sub" />
              </View>
              <View style={[styles.line, { backgroundColor: t.c.border }]} />
            </View>
            <View style={styles.routeRow}>
              <Tile icon="card" size={38} iconSize={18} bg="warnSoft" fg="warn" radius={10} />
              <View style={styles.flex1}>
                <AppText variant="caption" weight="regular" color="muted">
                  {B.to}
                </AppText>
                <AppText weight="semibold">{accountLong(card)}</AppText>
              </View>
            </View>
          </View>

          <View style={{ gap: 8 }}>
            <AppText variant="caption" color="sub">
              {B.amount}
            </AppText>
            {choice === 'custom' ? (
              <Input
                label=""
                prefix="₹"
                value={custom}
                onChangeText={(v) => {
                  setCustom(sanitizeLimit(v));
                  setError(false);
                }}
                keyboardType="decimal-pad"
                placeholder={B.customPh}
                error={error ? B.error : undefined}
                testID="bill-custom"
              />
            ) : (
              <View
                style={[styles.amountBox, { borderColor: t.c.brand, backgroundColor: t.c.subtle }]}
              >
                <Money
                  paise={amount ?? 0}
                  sign="none"
                  variant="title"
                  weight="bold"
                  style={{ fontSize: 24 }}
                />
              </View>
            )}
            <View style={styles.chips}>
              {opts.map((o) => (
                <Chip
                  key={o.key}
                  label={o.label}
                  on={choice === o.key}
                  onPress={() => {
                    setChoice(o.key);
                    setError(false);
                  }}
                  testID={`bill-${o.key}`}
                />
              ))}
            </View>
            {error && choice !== 'custom' ? (
              <AppText variant="caption" color="exp">
                {B.error}
              </AppText>
            ) : null}
          </View>

          <View style={{ gap: 8 }}>
            <AppText variant="caption" color="sub">
              {B.paidOn}
            </AppText>
            <Chip
              icon="cal"
              label={dayLabel(dayOffset, at)}
              caret
              onPress={() => setPicker('day')}
              testID="bill-day"
            />
          </View>

          <View style={{ gap: 8 }}>
            <AppText variant="caption" color="sub">
              {B.matching}
            </AppText>
            {match && amount ? (
              <View style={[styles.match, { borderColor: t.c.brand }]} testID="bill-match">
                <View style={[styles.radio, { backgroundColor: t.c.brand }]}>
                  <Icon name="check" size={12} color="onBrand" />
                </View>
                <View style={styles.flex1}>
                  <View style={[styles.row, { gap: 6 }]}>
                    <AppText weight="semibold">{`CC bill XX${card.last4 ?? ''}`}</AppText>
                    <Badge label={B.bestMatch} tone="inc" />
                  </View>
                  <AppText variant="caption" weight="regular" color="muted">
                    {`${formatTimeIST(match.occurredAt)} · ${accountShort(from ?? null)}`}
                  </AppText>
                </View>
                <Money paise={amount} sign="none" weight="semibold" />
              </View>
            ) : (
              <View style={[styles.noMatch, { borderColor: t.c.strong }]}>
                <Icon name="hour" size={16} color="muted" />
                <AppText variant="caption" weight="regular" color="muted" style={styles.flex1}>
                  {B.noMatch}
                </AppText>
              </View>
            )}
          </View>

          <View style={[styles.note, { backgroundColor: t.c.brandSoft }]}>
            <Icon name="swap" size={20} color="link" />
            <AppText style={styles.flex1}>
              <AppText weight="semibold">{B.savedAs}</AppText>
              {B.savedAsBody(from?.nickname ?? '', card.nickname)}
            </AppText>
          </View>

          <Button
            label={B.save(amount ? formatINR(amount, { masked: t.masked }) : '₹0')}
            icon="checkCircle"
            onPress={save}
            testID="bill-save"
          />
        </>
      )}

      <OptionSheet
        open={picker === 'from'}
        title={B.from}
        value={fromId ?? -1}
        options={banks.map((b) => ({ value: b.id, label: accountLong(b), icon: 'bank' as const }))}
        onPick={setFromId}
        onClose={() => setPicker(null)}
      />
      <OptionSheet
        open={picker === 'day'}
        title={B.paidOn}
        value={at}
        options={days.map((d) => ({ value: d.at, label: dayLabel(d.offset, d.at) }))}
        onPick={setAt}
        onClose={() => setPicker(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 18 },
  between: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  close: {
    width: 44,
    height: 44,
    marginTop: -8,
    marginRight: -10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex1: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  route: { borderRadius: 18, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 4 },
  routeRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  arrowRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  line: { flex: 1, height: 1 },
  arrow: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amountBox: {
    height: 60,
    borderRadius: 12,
    borderWidth: 1.5,
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  match: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noMatch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 12, borderRadius: 14 },
});
