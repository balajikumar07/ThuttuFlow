/**
 * 5C: pay back (or, for money lent, receive back) all or part of an entry.
 * Bank / UPI on a borrowed entry lists unlinked bank debits from the last 14 days, best match
 * first; the picked debit becomes `debt_repayment`, never spending. At ₹0 left it is settled.
 */
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { copy } from '@/copy';
import { useDb } from '@/db/DbProvider';
import { addPayment, listRepayDebits } from '@/db/queries/borrowed';
import { entryDays } from '@/domain/addEntry';
import {
  amountLeft,
  halfOf,
  payAmount,
  rankDebits,
  type BorrowItem,
  type Method,
  type PayChoice,
} from '@/domain/borrowed';
import { formatDate, formatDayMonth, formatTimeIST, istParts, nowMs } from '@/domain/dates';
import { formatINR } from '@/domain/money';
import { sanitizeLimit } from '@/domain/accountDraft';
import { useDataStore } from '@/state/dataStore';
import { useTheme } from '@/theme';

import { AppText } from '../AppText';
import { Badge } from '../Badge';
import { Button } from '../Button';
import { Chip } from '../Chip';
import { Icon } from '../Icon';
import { Input } from '../Input';
import { Money } from '../Money';
import { OptionSheet } from '../OptionSheet';
import { Sheet } from '../Sheet';
import { useToast } from '../Toast';

const P = copy.borrowed.pay;

export function PaySheet({ item, onClose }: { item: BorrowItem | null; onClose: () => void }) {
  return (
    <Sheet open={item !== null} onClose={onClose} snapPoints={['92%']} testID="bw-pay-sheet">
      {item ? <PayBody key={item.id} item={item} onClose={onClose} /> : null}
    </Sheet>
  );
}

export function PayBody({ item, onClose }: { item: BorrowItem; onClose: () => void }) {
  const t = useTheme();
  const { db } = useDb();
  const toast = useToast();
  const bump = useDataStore((s) => s.bump);
  const dir = item.direction;
  const [now] = useState(() => Date.now());
  const days = useMemo(() => entryDays(now), [now]);
  const debits = useMemo(
    () => (dir === 'borrowed' ? listRepayDebits(db, now) : []),
    [db, dir, now],
  );
  const left = amountLeft(item);

  const [choice, setChoice] = useState<PayChoice>('full');
  const [custom, setCustom] = useState('');
  const [method, setMethod] = useState<Method>(item.receivedVia);
  /** undefined = follow the best match; null = none picked. */
  const [pick, setPick] = useState<number | null | undefined>(undefined);
  const [at, setAt] = useState(now);
  const [note, setNote] = useState('');
  const [dayOpen, setDayOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const amt = payAmount(choice, left, custom);
  const ranked = rankDebits(debits, amt.ok ? amt.paise : null, item.person);
  const picked = pick === undefined ? (ranked.find((d) => d.best)?.id ?? null) : pick;

  const dayLabel = (offset: number, ts: number) => {
    if (offset === 0) return `${copy.add.today}, ${formatDate(ts)}`;
    if (offset === 1) return `${copy.add.yesterday}, ${formatDate(ts)}`;
    return formatDate(ts);
  };
  const dayOffset = days.find((d) => d.at === at)?.offset ?? 0;

  const save = () => {
    if (!amt.ok) {
      setError(amt.error === 'tooMuch' ? P.errors.tooMuch : P.errors.amount);
      return;
    }
    let settled = false;
    try {
      settled = addPayment(
        db,
        {
          borrowingId: item.id,
          amount: amt.paise,
          paidOn: at,
          method,
          linkTxId: method === 'bank' && dir === 'borrowed' ? picked : null,
          note: note.trim() || null,
        },
        nowMs(),
      ).settled;
    } catch {
      toast.show(P.failed);
      return;
    }
    bump();
    toast.show(settled ? P.settled(item.person) : P.saved(formatINR(amt.paise)));
    onClose();
  };

  const chips: { key: PayChoice; label: string }[] = [
    { key: 'full', label: P.full(formatINR(left, { masked: t.masked })) },
    { key: 'half', label: P.half(formatINR(halfOf(left), { masked: t.masked })) },
    { key: 'custom', label: P.custom },
  ];

  return (
    <View style={styles.body} testID="pay-form">
      <View style={styles.between}>
        <View style={styles.flex1}>
          <AppText variant="section">{P.title[dir](item.person)}</AppText>
          <AppText variant="caption" color="sub">
            {P.remaining(
              formatINR(left, { masked: t.masked }),
              formatINR(item.amount, { masked: t.masked }),
            )}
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

      <View style={{ gap: 8 }}>
        <AppText variant="caption" color="sub">
          {P.amount[dir]}
        </AppText>
        {choice === 'custom' ? (
          <Input
            label=""
            prefix="₹"
            value={custom}
            onChangeText={(v) => {
              setCustom(sanitizeLimit(v));
              setError(null);
            }}
            keyboardType="decimal-pad"
            placeholder={P.customPh}
            error={error ?? undefined}
            testID="pay-custom"
          />
        ) : (
          <View style={[styles.amountBox, { borderColor: t.c.brand, backgroundColor: t.c.subtle }]}>
            <Money
              paise={amt.ok ? amt.paise : 0}
              sign="none"
              variant="title"
              weight="bold"
              style={{ fontSize: 24 }}
              testID="pay-amount"
            />
          </View>
        )}
        <View style={styles.chips}>
          {chips.map((c) => (
            <Chip
              key={c.key}
              label={c.label}
              on={choice === c.key}
              onPress={() => {
                setChoice(c.key);
                setError(null);
              }}
              testID={`pay-choice-${c.key}`}
            />
          ))}
        </View>
        <AppText variant="caption" weight="regular" color="muted">
          {P.partial}
        </AppText>
      </View>

      <View style={{ gap: 8 }}>
        <AppText variant="caption" color="sub">
          {P.how[dir]}
        </AppText>
        <View style={styles.methods}>
          {(['cash', 'bank'] as const).map((m) => {
            const on = method === m;
            return (
              <Pressable
                key={m}
                onPress={() => setMethod(m)}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                style={[
                  styles.method,
                  {
                    borderWidth: on ? 2 : 1,
                    borderColor: on ? t.c.brand : t.c.border,
                    backgroundColor: on ? t.c.brandSoft : t.c.surface,
                  },
                ]}
                testID={`pay-method-${m}`}
              >
                <Icon name={m === 'cash' ? 'cash' : 'bank'} size={24} color={on ? 'link' : 'sub'} />
                <AppText weight="semibold">{m === 'cash' ? P.cash[dir] : P.bank[dir]}</AppText>
                <AppText variant="caption" weight="regular" color="sub">
                  {m === 'cash' ? P.cashSub : P.bankSub[dir]}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      {method === 'bank' && dir === 'borrowed' ? (
        <View style={{ gap: 8 }}>
          <AppText variant="caption" color="sub">
            {P.debits}
          </AppText>
          {ranked.length === 0 ? (
            <View style={[styles.noMatch, { borderColor: t.c.strong }]}>
              <Icon name="hour" size={16} color="muted" />
              <AppText variant="caption" weight="regular" color="muted" style={styles.flex1}>
                {P.noDebits}
              </AppText>
            </View>
          ) : (
            <View
              style={[styles.debits, { borderColor: t.c.border, backgroundColor: t.c.surface }]}
            >
              {ranked.map((d, i) => {
                const on = d.id === picked;
                const p = istParts(d.occurredAt);
                return (
                  <Pressable
                    key={d.id}
                    onPress={() => setPick(on ? null : d.id)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    style={[
                      styles.debitRow,
                      i > 0 && { borderTopWidth: 1, borderTopColor: t.c.border },
                    ]}
                    testID={`pay-debit-${d.id}`}
                  >
                    {on ? (
                      <View style={[styles.radio, { backgroundColor: t.c.brand }]}>
                        <Icon name="check" size={12} color="onBrand" />
                      </View>
                    ) : (
                      <View style={[styles.radio, { borderWidth: 1.5, borderColor: t.c.strong }]} />
                    )}
                    <View style={styles.flex1}>
                      <View style={[styles.row, { gap: 6 }]}>
                        <AppText weight="semibold" numberOfLines={1} style={styles.shrink}>
                          {d.merchant ?? P.debitFallback}
                        </AppText>
                        {d.best ? <Badge label={P.bestMatch} tone="inc" /> : null}
                      </View>
                      <AppText variant="caption" weight="regular" color="muted">
                        {`${formatDayMonth(p.y, p.m, p.d)}, ${formatTimeIST(d.occurredAt)} · ${d.account ?? ''}${d.last4 ? ` ••${d.last4}` : ''}`}
                      </AppText>
                    </View>
                    <Money paise={d.amount} sign="none" weight="semibold" />
                  </Pressable>
                );
              })}
            </View>
          )}
          <AppText variant="caption" weight="regular" color="muted">
            {P.linkNote}
          </AppText>
        </View>
      ) : null}

      <View style={{ gap: 8 }}>
        <AppText variant="caption" color="sub">
          {P.date}
        </AppText>
        <Chip
          icon="cal"
          label={dayLabel(dayOffset, at)}
          caret
          onPress={() => setDayOpen(true)}
          testID="pay-day"
        />
      </View>

      <Input
        label={P.note}
        value={note}
        onChangeText={setNote}
        placeholder={P.notePh}
        maxLength={140}
        testID="pay-note"
      />

      {error && choice !== 'custom' ? (
        <AppText variant="caption" color="exp">
          {error}
        </AppText>
      ) : null}

      <Button label={P.save[dir]} icon="checkCircle" onPress={save} testID="pay-save" />

      <OptionSheet
        open={dayOpen}
        title={P.date}
        value={at}
        options={days.map((d) => ({ value: d.at, label: dayLabel(d.offset, d.at) }))}
        onPick={setAt}
        onClose={() => setDayOpen(false)}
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
  shrink: { flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  amountBox: {
    height: 60,
    borderRadius: 12,
    borderWidth: 1.5,
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  methods: { flexDirection: 'row', gap: 10 },
  method: { flex: 1, gap: 8, padding: 14, borderRadius: 16 },
  debits: { borderRadius: 18, borderWidth: 1, paddingHorizontal: 14 },
  debitRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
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
});
