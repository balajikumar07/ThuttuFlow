import { Pressable, StyleSheet, View } from 'react-native';

import { copy } from '@/copy';
import { formatTimeIST } from '@/domain/dates';
import {
  accountShort,
  displayKind,
  rowTitle,
  type CategoryRef,
  type LedgerRow,
} from '@/domain/ledger';
import { slotColor, useTheme, withAlpha } from '@/theme';

import { AppText } from '../AppText';
import { Badge } from '../Badge';
import { Icon } from '../Icon';
import { isIconName, type IconName } from '../iconNames';
import { Money } from '../Money';
import { Tile } from '../Tile';

function iconOf(c: CategoryRef | null, fallback: IconName): IconName {
  return c && isIconName(c.icon) ? c.icon : fallback;
}

/** `catTile()`: chart-slot colour for expenses, green for income, blue for transfers, amber for review. */
export function CategoryTile({ row, size = 42 }: { row: LedgerRow; size?: number }) {
  const t = useTheme();
  const iconSize = Math.round(size * 0.48);
  if (row.kind === 'transfer')
    return <Tile icon="swap" size={size} iconSize={iconSize} bg="xferSoft" fg="xfer" radius={12} />;
  if (row.kind === 'income')
    return (
      <Tile
        icon={iconOf(row.category, 'bank')}
        size={size}
        iconSize={iconSize}
        bg="incSoft"
        fg="inc"
        radius={12}
      />
    );
  if (row.needsReview || !row.category || row.category.kind !== 'expense')
    return (
      <Tile
        icon={iconOf(row.category, 'help')}
        size={size}
        iconSize={iconSize}
        bg="warnSoft"
        fg="warn"
        radius={12}
      />
    );
  const c = slotColor(t.chart, row.category.colorSlot);
  return (
    <Tile
      icon={iconOf(row.category, 'more')}
      size={size}
      iconSize={iconSize}
      bg={{ raw: withAlpha(c, 0.13) }}
      fg={{ raw: c }}
      radius={12}
    />
  );
}

/** "HDFC ••4821 → Coral ••9012 · UPI · GPay · 8:15 PM" */
export function rowMeta(r: LedgerRow): string {
  const acct = accountShort(r.account) + (r.toAccount ? ` → ${accountShort(r.toAccount)}` : '');
  const mode = r.mode ? r.mode + (r.upiApp ? ` · ${r.upiApp}` : '') : (r.upiApp ?? '');
  return [acct, mode, formatTimeIST(r.occurredAt)].filter(Boolean).join(' · ');
}

export interface TxRowProps {
  row: LedgerRow;
  onPress?: () => void;
  showNote?: boolean;
  divider?: boolean;
}

/** `.tx` row: tile, title, Auto/Manual badge + meta, optional note, signed amount. */
export function TxRow({ row, onPress, showNote, divider }: TxRowProps) {
  const t = useTheme();
  const auto = row.source === 'sms';
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      testID={`tx-${row.id}`}
      style={[styles.row, divider && { borderTopWidth: 1, borderTopColor: t.c.border }]}
    >
      <CategoryTile row={row} />
      <View style={styles.mid}>
        <AppText variant="bodyStrong" weight="semibold" numberOfLines={1}>
          {rowTitle(row)}
        </AppText>
        <View style={styles.meta}>
          <Badge
            label={auto ? copy.home.auto : copy.home.manual}
            tone={auto ? 'neutral' : 'brand'}
          />
          {row.needsReview ? <Badge label={copy.ledger.needsReview} tone="warn" /> : null}
          <AppText variant="caption" color="sub" numberOfLines={1} style={styles.flex1}>
            {rowMeta(row)}
          </AppText>
        </View>
        {showNote && row.note ? (
          <View style={styles.meta}>
            <Icon name="note" size={14} color="muted" />
            <AppText
              variant="caption"
              weight="regular"
              color="muted"
              numberOfLines={1}
              style={[styles.flex1, styles.italic]}
            >
              {row.note}
            </AppText>
          </View>
        ) : null}
      </View>
      <Money paise={row.amount} kind={displayKind(row)} weight="semibold" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, minHeight: 64 },
  mid: { flex: 1, minWidth: 0, gap: 3 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  flex1: { flex: 1 },
  italic: { fontStyle: 'italic' },
});
