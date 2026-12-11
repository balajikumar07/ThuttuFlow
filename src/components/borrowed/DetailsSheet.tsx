/**
 * Borrowed / lent entry details: amounts, dates, how it came in, and every payment so far.
 * Read-only. New UI: the design has the "Details" button but no frame for this sheet.
 */
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { copy } from '@/copy';
import { useDb } from '@/db/DbProvider';
import { listPayments } from '@/db/queries/borrowed';
import { amountLeft, initials, type BorrowItem } from '@/domain/borrowed';
import { formatDate } from '@/domain/dates';
import { useTheme } from '@/theme';

import { AppText } from '../AppText';
import { Icon } from '../Icon';
import { Money } from '../Money';
import { Sheet } from '../Sheet';

const D = copy.borrowed.details;
const C = copy.borrowed.card;

export function DetailsSheet({ item, onClose }: { item: BorrowItem | null; onClose: () => void }) {
  return (
    <Sheet open={item !== null} onClose={onClose} testID="bw-details-sheet">
      {item ? <DetailsBody key={item.id} item={item} onClose={onClose} /> : null}
    </Sheet>
  );
}

function DetailsBody({ item, onClose }: { item: BorrowItem; onClose: () => void }) {
  const t = useTheme();
  const { db } = useDb();
  const pays = useMemo(() => listPayments(db, item.id), [db, item.id]);
  const dir = item.direction;
  const how = (m: 'cash' | 'bank', acc: string | null) =>
    dir === 'borrowed'
      ? m === 'cash'
        ? C.paidCash
        : C.paidBank(acc)
      : m === 'cash'
        ? C.gotCash
        : C.gotBank(acc);

  const rows: [string, React.ReactNode][] = [
    [D.original, <Money key="o" paise={item.amount} sign="none" variant="caption" />],
    [D.left, <Money key="l" paise={amountLeft(item)} sign="none" variant="caption" />],
    [D.on[dir], formatDate(item.borrowedOn)],
    [D.due, item.dueDate !== null ? formatDate(item.dueDate) : '—'],
    [D.via[dir], copy.borrowed.mode[item.receivedVia]],
  ];
  if (item.note) rows.push([D.note, item.note]);

  return (
    <View style={styles.body} testID="bw-details">
      <View style={styles.between}>
        <View style={[styles.row, { gap: 12 }]}>
          <View style={[styles.avatar, { backgroundColor: t.c.subtle }]}>
            <AppText weight="semibold">{initials(item.person)}</AppText>
          </View>
          <AppText variant="section">{item.person}</AppText>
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

      <View style={[styles.box, { backgroundColor: t.c.subtle }]}>
        {rows.map(([label, value], i) => (
          <View
            key={label}
            style={[styles.metaRow, i > 0 && { borderTopWidth: 1, borderTopColor: t.c.border }]}
          >
            <AppText variant="caption" color="sub" style={styles.label}>
              {label}
            </AppText>
            {typeof value === 'string' ? (
              <AppText variant="caption" style={styles.value}>
                {value}
              </AppText>
            ) : (
              <View style={styles.valueBox}>{value}</View>
            )}
          </View>
        ))}
      </View>

      <View style={{ gap: 8 }}>
        <AppText variant="caption" color="sub">
          {D.payments}
        </AppText>
        {pays.length === 0 ? (
          <AppText variant="caption" weight="regular" color="muted">
            {D.noPayments}
          </AppText>
        ) : (
          pays.map((p) => (
            <View
              key={p.id}
              style={[styles.payRow, { borderColor: t.c.border, backgroundColor: t.c.surface }]}
              testID={`bw-payment-${p.id}`}
            >
              <Icon name={p.method === 'cash' ? 'cash' : 'bank'} size={18} color="sub" />
              <View style={styles.flex1}>
                <AppText variant="caption">
                  {D.payRow(formatDate(p.paidOn), how(p.method, p.account))}
                </AppText>
                {p.note ? (
                  <AppText variant="caption" weight="regular" color="muted">
                    {p.note}
                  </AppText>
                ) : null}
              </View>
              <Money paise={p.amount} sign="none" weight="semibold" variant="caption" />
            </View>
          ))
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 18 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center' },
  close: {
    width: 44,
    height: 44,
    marginRight: -10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  box: { borderRadius: 14, paddingHorizontal: 14, paddingVertical: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  label: { width: 120 },
  value: { flex: 1, textAlign: 'right' },
  valueBox: { flex: 1, alignItems: 'flex-end' },
  flex1: { flex: 1 },
  payRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
});
