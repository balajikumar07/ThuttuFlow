/**
 * 3B: transaction details and edit. Save writes merchant, category, mode, UPI app, note and
 * the accounting classification. "Always assign" saves a merchant rule on this phone.
 * Delete is a soft delete after a confirm.
 */
import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { copy } from '@/copy';
import { useDb } from '@/db/DbProvider';
import { addPayment, listBorrowings } from '@/db/queries/borrowed';
import {
  deleteTx,
  listCategories,
  saveMerchantRule,
  updateTx,
  type Classification,
} from '@/db/queries/ledger';
import { amountLeft } from '@/domain/borrowed';
import { formatLongDateTime, nowMs } from '@/domain/dates';
import { formatINR } from '@/domain/money';
import { accountLong, displayKind, kindLabel, type LedgerRow } from '@/domain/ledger';
import { useDataStore } from '@/state/dataStore';
import { useTheme } from '@/theme';

import { AppText } from '../AppText';
import { Badge } from '../Badge';
import { Button } from '../Button';
import { Icon } from '../Icon';
import { InfoBox } from '../InfoBox';
import { isIconName, type IconName } from '../iconNames';
import { Input } from '../Input';
import { Money } from '../Money';
import { OptionSheet } from '../OptionSheet';
import { Sheet } from '../Sheet';
import { Tile } from '../Tile';
import { useToast } from '../Toast';
import { Toggle } from '../Toggle';
import { CategoryTile } from './TxRow';

const D = copy.detail;

function classOf(r: LedgerRow): Classification {
  if (r.subtype === 'debt_repayment' || r.subtype === 'borrowed_in') return 'keep';
  if (r.kind !== 'transfer') return 'normal';
  return r.subtype === 'card_bill' ? 'bill' : 'self';
}

/** First word of the merchant, the keyword for a rule ("Swiggy Instamart" → "Swiggy"). */
export function ruleKeyword(merchant: string): string {
  return merchant.trim().split(/\s+/)[0] ?? '';
}

export function TxDetailSheet({ row, onClose }: { row: LedgerRow | null; onClose: () => void }) {
  return (
    <Sheet open={row !== null} onClose={onClose} snapPoints={['90%']} testID="tx-sheet">
      {row ? <DetailBody key={row.id} row={row} onClose={onClose} /> : null}
    </Sheet>
  );
}

function DetailBody({ row, onClose }: { row: LedgerRow; onClose: () => void }) {
  const t = useTheme();
  const { db } = useDb();
  const toast = useToast();
  const bump = useDataStore((s) => s.bump);
  const cats = useMemo(() => listCategories(db).filter((c) => c.kind === 'expense'), [db]);

  const [merchant, setMerchant] = useState(row.merchant ?? '');
  const [categoryId, setCategoryId] = useState<number | null>(row.category?.id ?? null);
  const [mode, setMode] = useState(row.mode ?? '');
  const [upi, setUpi] = useState(row.upiApp ?? '');
  const [note, setNote] = useState(row.note ?? '');
  const [cls, setCls] = useState<Classification>(classOf(row));
  const [rule, setRule] = useState(row.source === 'sms');
  const [linkOpen, setLinkOpen] = useState(false);
  const canLink = row.kind === 'expense' && row.account !== null && row.account.type !== 'card';
  const openBorrowed = useMemo(
    () =>
      canLink
        ? listBorrowings(db, 'borrowed').filter(
            (b) => b.status === 'active' && amountLeft(b) >= row.amount,
          )
        : [],
    [canLink, db, row.amount],
  );

  const isExpense = cls === 'normal' && row.kind !== 'income';
  const catName = cats.find((c) => c.id === categoryId)?.name ?? row.category?.name ?? '';
  const keyword = ruleKeyword(merchant);
  const showRule = isExpense && row.source === 'sms' && !!keyword && categoryId !== null;

  const meta: [IconName, string, string][] = [
    [
      'card',
      D.source,
      accountLong(row.account) + (row.toAccount ? ` → ${accountLong(row.toAccount)}` : ''),
    ],
    ['list', D.ref, row.ref ?? (row.account?.type === 'cash' ? D.noRef : D.noRefManual)],
    [
      row.source === 'sms' ? 'shield' : 'pencil',
      D.capture,
      row.source === 'sms' ? D.parsed : D.added,
    ],
  ];

  const save = () => {
    const now = nowMs();
    updateTx(
      db,
      row,
      {
        merchant: merchant.trim() || null,
        categoryId: isExpense || row.kind === 'income' ? categoryId : null,
        mode: mode.trim() || null,
        upiApp: upi.trim() || null,
        note: note.trim() || null,
        classification: cls,
      },
      now,
    );
    if (showRule && rule && categoryId !== null) saveMerchantRule(db, keyword, categoryId, now);
    bump();
    toast.show(D.saved);
    onClose();
  };

  const remove = () => {
    Alert.alert(D.delete, `${D.delete}?`, [
      { text: copy.lock.eraseCancel, style: 'cancel' },
      {
        text: D.delete,
        style: 'destructive',
        onPress: () => {
          deleteTx(db, row.id, nowMs());
          bump();
          toast.show(D.deleted);
          onClose();
        },
      },
    ]);
  };

  const linkTo = (borrowingId: number) => {
    const b = openBorrowed.find((x) => x.id === borrowingId);
    if (!b) return;
    addPayment(
      db,
      {
        borrowingId,
        amount: row.amount,
        paidOn: row.occurredAt,
        method: row.account?.type === 'cash' ? 'cash' : 'bank',
        linkTxId: row.id,
        note: null,
      },
      nowMs(),
    );
    bump();
    toast.show(D.linked(b.person));
    onClose();
  };

  const kind = displayKind(row);
  return (
    <View style={styles.body} testID="tx-detail">
      <View style={styles.between}>
        <AppText variant="section">{D.title}</AppText>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={D.close}
          style={styles.close}
        >
          <Icon name="x" size={22} color="sub" />
        </Pressable>
      </View>

      <View style={styles.hero}>
        <CategoryTile row={row} size={56} />
        <Money
          paise={row.amount}
          kind={kind}
          variant="hero"
          style={{ fontSize: 30, lineHeight: 36 }}
        />
        <View style={styles.badges}>
          <Badge label={kindLabel(row)} tone={kind} />
          {row.category ? <Badge label={row.category.name} /> : null}
          <Badge
            label={row.source === 'sms' ? copy.home.auto : copy.home.manual}
            tone={row.source === 'sms' ? 'neutral' : 'brand'}
          />
        </View>
        <AppText variant="caption" color="sub">
          {formatLongDateTime(row.occurredAt)}
        </AppText>
      </View>

      <View style={[styles.metaBox, { backgroundColor: t.c.subtle }]}>
        {meta.map(([icon, label, value], i) => (
          <View
            key={label}
            style={[styles.metaRow, i > 0 && { borderTopWidth: 1, borderTopColor: t.c.border }]}
          >
            <Icon name={icon} size={16} color="muted" />
            <AppText variant="caption" color="sub" style={styles.metaLabel}>
              {label}
            </AppText>
            <AppText variant="caption" style={styles.metaValue}>
              {value}
            </AppText>
          </View>
        ))}
      </View>

      <Input
        label={D.merchant}
        icon="pencil"
        value={merchant}
        onChangeText={setMerchant}
        maxLength={60}
        testID="tx-merchant"
      />

      {isExpense ? (
        <View style={{ gap: 8 }}>
          <AppText variant="caption" color="sub">
            {D.category}
          </AppText>
          <View style={styles.grid}>
            {cats.map((c) => {
              const on = c.id === categoryId;
              return (
                <Pressable
                  key={c.id}
                  testID={`tx-cat-${c.id}`}
                  onPress={() => setCategoryId(c.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  style={[
                    styles.catCell,
                    {
                      borderColor: on ? t.c.brand : t.c.border,
                      borderWidth: on ? 1.5 : 1,
                      backgroundColor: on ? t.c.brandSoft : t.c.surface,
                    },
                  ]}
                >
                  <Icon
                    name={isIconName(c.icon) ? c.icon : 'more'}
                    size={20}
                    color={on ? 'link' : 'sub'}
                  />
                  <AppText variant="caption" color={on ? 'link' : 'sub'} numberOfLines={1}>
                    {c.name}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      <View style={styles.pair}>
        <View style={styles.flex1}>
          <Input label={D.mode} value={mode} onChangeText={setMode} maxLength={30} />
        </View>
        <View style={styles.flex1}>
          <Input label={D.upi} value={upi} onChangeText={setUpi} placeholder="—" maxLength={30} />
        </View>
      </View>

      <Input
        label={D.notes}
        value={note}
        onChangeText={setNote}
        placeholder={D.notePh}
        multiline
        maxLength={140}
        testID="tx-note"
      />

      {showRule ? (
        <View style={[styles.ruleCard, { borderColor: t.c.border, backgroundColor: t.c.surface }]}>
          <Tile icon="spark" size={36} iconSize={18} bg="brandSoft" fg="link" radius={10} />
          <View style={styles.flex1}>
            <AppText weight="semibold">{D.rule(keyword, catName)}</AppText>
            <AppText variant="caption" color="sub">
              {D.ruleSub}
            </AppText>
          </View>
          <Toggle value={rule} onChange={setRule} accessibilityLabel={D.rule(keyword, catName)} />
        </View>
      ) : null}

      {canLink ? (
        <Pressable
          onPress={() => setLinkOpen(true)}
          accessibilityRole="button"
          style={[styles.ruleCard, { borderColor: t.c.border, backgroundColor: t.c.surface }]}
          testID="tx-link-borrow"
        >
          <Tile icon="link" size={36} iconSize={18} bg="warnSoft" fg="warn" radius={10} />
          <AppText weight="medium" style={styles.flex1}>
            {D.linkBorrow}
          </AppText>
          <Icon name="chevR" size={20} color="muted" />
        </Pressable>
      ) : null}

      {cls === 'keep' ? (
        <InfoBox icon="link">{D.debtLinked}</InfoBox>
      ) : (
        <View style={{ gap: 8 }}>
          <AppText variant="caption" color="sub">
            {D.classTitle}
          </AppText>
          <View
            style={[styles.classCard, { borderColor: t.c.border, backgroundColor: t.c.surface }]}
          >
            {D.classes.map((c, i) => {
              const on = c.key === cls;
              return (
                <Pressable
                  key={c.key}
                  testID={`tx-class-${c.key}`}
                  onPress={() => setCls(c.key)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  style={[
                    styles.classRow,
                    i > 0 && { borderTopWidth: 1, borderTopColor: t.c.border },
                  ]}
                >
                  {on ? (
                    <View style={[styles.radio, { backgroundColor: t.c.brand }]}>
                      <Icon name="check" size={12} color="onBrand" />
                    </View>
                  ) : (
                    <View style={[styles.radio, { borderWidth: 1.5, borderColor: t.c.strong }]} />
                  )}
                  <View style={styles.flex1}>
                    <AppText weight={on ? 'semibold' : 'regular'}>{c.label}</AppText>
                    <AppText variant="caption" weight="regular" color="muted">
                      {c.sub}
                    </AppText>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      <View style={styles.footer}>
        <Button
          label={D.delete}
          icon="trash"
          variant="secondary"
          onPress={remove}
          style={styles.delete}
          testID="tx-delete"
        />
        <Button label={D.save} onPress={save} style={styles.flex1} testID="tx-save" />
      </View>

      <OptionSheet
        open={linkOpen}
        title={D.linkBorrowTitle}
        empty={D.linkBorrowNone}
        value={-1}
        options={openBorrowed.map((b) => ({
          value: b.id,
          label: D.linkOption(b.person, formatINR(amountLeft(b), { masked: t.masked })),
          icon: 'users' as const,
        }))}
        onPick={linkTo}
        onClose={() => setLinkOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 20 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  close: {
    width: 44,
    height: 44,
    marginRight: -10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hero: { alignItems: 'center', gap: 8, marginTop: -6 },
  badges: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'center' },
  metaBox: { borderRadius: 14, paddingHorizontal: 14, paddingVertical: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  metaLabel: { width: 104 },
  metaValue: { flex: 1, textAlign: 'right' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catCell: {
    width: '31.5%',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: 12,
  },
  pair: { flexDirection: 'row', gap: 12 },
  flex1: { flex: 1 },
  ruleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  classCard: { borderRadius: 18, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 2 },
  classRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: { flexDirection: 'row', gap: 10, paddingTop: 4 },
  delete: { paddingHorizontal: 18 },
});
