/**
 * 6E: set or remove a monthly limit per expense category. Same limit every month.
 * Blank = no limit.
 */
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { copy } from '@/copy';
import { useDb } from '@/db/DbProvider';
import { getBudgets, saveBudgets } from '@/db/queries/accounts';
import { listCategories } from '@/db/queries/ledger';
import { sanitizeLimit } from '@/domain/accountDraft';
import { formatINR, parseAmountInput, type Paise } from '@/domain/money';
import { useDataStore } from '@/state/dataStore';
import { RADIUS, slotColor, TYPE, useTheme, withAlpha } from '@/theme';

import { AppText } from '../AppText';
import { Button } from '../Button';
import { Icon } from '../Icon';
import { isIconName } from '../iconNames';
import { Money } from '../Money';
import { Sheet } from '../Sheet';
import { Tile } from '../Tile';
import { useToast } from '../Toast';

const L = copy.accounts.limitsSheet;

export function LimitsSheet({
  open,
  spent,
  onClose,
}: {
  open: boolean;
  spent: ReadonlyMap<number, Paise>;
  onClose: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} snapPoints={['92%']} testID="limits-sheet">
      {open ? <LimitsBody spent={spent} onClose={onClose} /> : null}
    </Sheet>
  );
}

/** Text in the field → paise (null = blank / no limit, 'bad' = can't read it). */
export function parseLimitField(text: string): Paise | null | 'bad' {
  if (!text.trim()) return null;
  const p = parseAmountInput(text.replace(/,/g, ''));
  return p.ok ? p.paise : 'bad';
}

export function LimitsBody({
  spent,
  onClose,
}: {
  spent: ReadonlyMap<number, Paise>;
  onClose: () => void;
}) {
  const t = useTheme();
  const { db } = useDb();
  const toast = useToast();
  const bump = useDataStore((s) => s.bump);
  const cats = useMemo(() => listCategories(db).filter((c) => c.kind === 'expense'), [db]);
  const [text, setText] = useState<Record<number, string>>(() => {
    const b = getBudgets(db);
    return Object.fromEntries([...b].map(([id, p]) => [id, String(p / 100)]));
  });
  const [shown, setShown] = useState<Set<number>>(() => new Set(Object.keys(text).map(Number)));
  const [bad, setBad] = useState<Set<number>>(new Set());

  const total = Object.values(text).reduce((s, v) => {
    const p = parseLimitField(v);
    return typeof p === 'number' ? s + p : s;
  }, 0);

  const save = () => {
    const out = new Map<number, Paise>();
    const wrong = new Set<number>();
    for (const [id, v] of Object.entries(text)) {
      const p = parseLimitField(v);
      if (p === 'bad') wrong.add(Number(id));
      else if (p !== null) out.set(Number(id), p);
    }
    if (wrong.size) {
      setBad(wrong);
      toast.show(L.invalid);
      return;
    }
    saveBudgets(db, out);
    bump();
    toast.show(L.saved);
    onClose();
  };

  return (
    <View style={styles.body} testID="limits-form">
      <View style={styles.between}>
        <View style={styles.flex1}>
          <AppText variant="section">{L.title}</AppText>
          <AppText variant="caption" color="sub">
            {L.sub}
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

      <View style={[styles.list, { borderColor: t.c.border, backgroundColor: t.c.surface }]}>
        {cats.map((c, i) => {
          const color = slotColor(t.chart, c.colorSlot);
          const open = shown.has(c.id);
          return (
            <View
              key={c.id}
              style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: t.c.border }]}
            >
              <Tile
                icon={isIconName(c.icon) ? c.icon : 'more'}
                size={32}
                iconSize={16}
                bg={{ raw: withAlpha(color, 0.13) }}
                fg={{ raw: color }}
                radius={10}
              />
              <View style={styles.name}>
                <AppText weight="medium" numberOfLines={1}>
                  {c.name}
                </AppText>
                <AppText variant="caption" weight="regular" color="muted">
                  {L.spent(formatINR(spent.get(c.id) ?? 0, { masked: t.masked }))}
                </AppText>
              </View>
              {open ? (
                <View
                  style={[
                    styles.field,
                    {
                      backgroundColor: t.c.subtle,
                      borderColor: bad.has(c.id) ? t.c.exp : t.c.border,
                      borderWidth: bad.has(c.id) ? 1.5 : 1,
                    },
                  ]}
                >
                  <AppText color="muted">₹</AppText>
                  <TextInput
                    testID={`limit-${c.id}`}
                    value={text[c.id] ?? ''}
                    onChangeText={(v) => {
                      setText((x) => ({ ...x, [c.id]: sanitizeLimit(v) }));
                      setBad(new Set());
                    }}
                    keyboardType="decimal-pad"
                    accessibilityLabel={`${c.name} limit`}
                    selectionColor={t.c.brand}
                    style={[TYPE.bodyStrong, styles.input, { color: t.c.ink }]}
                  />
                </View>
              ) : (
                <Pressable
                  testID={`limit-set-${c.id}`}
                  onPress={() => setShown((s) => new Set(s).add(c.id))}
                  accessibilityRole="button"
                  style={[styles.setBtn, { borderColor: t.c.border, backgroundColor: t.c.surface }]}
                >
                  <Icon name="plus" size={14} color="link" />
                  <AppText variant="caption" color="link">
                    {L.set}
                  </AppText>
                </Pressable>
              )}
            </View>
          );
        })}
      </View>

      <View style={[styles.between, { paddingHorizontal: 4 }]}>
        <AppText color="sub">{L.total}</AppText>
        <View style={[styles.rowGap, { gap: 4 }]}>
          <Money paise={total} sign="none" weight="bold" />
          <AppText weight="bold">{L.perMonthSuffix}</AppText>
        </View>
      </View>

      <Button label={L.save} icon="check" onPress={save} testID="limits-save" />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 16 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  close: {
    width: 44,
    height: 44,
    marginTop: -8,
    marginRight: -10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex1: { flex: 1 },
  rowGap: { flexDirection: 'row', alignItems: 'center' },
  list: { borderRadius: 18, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  name: { flex: 1, minWidth: 0, gap: 1 },
  field: {
    width: 112,
    height: 40,
    borderRadius: RADIUS.input,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
  },
  input: { flex: 1, paddingVertical: 0 },
  setBtn: {
    width: 112,
    height: 40,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
});
