/**
 * 8C Custom range picker: From / To boxes, a Monday-first month calendar, future days disabled.
 * First tap sets From, second sets To (swapped if earlier). Apply returns both days.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { SheetTitle } from '@/components/profile/parts';
import { Sheet } from '@/components/Sheet';
import { copy } from '@/copy';
import { addMonthsYM, istParts, monthLabel, toMonthKey, type YMD } from '@/domain/dates';
import { calendarCells, compareYmd, dayCount, ymdLabel } from '@/domain/reports';
import { useTheme } from '@/theme';

const R = copy.range;

export interface RangeSheetProps {
  open: boolean;
  from: YMD;
  to: YMD;
  now: number;
  /** "2 Dec, 10:30 AM" when SMS tracking started, for the note. */
  trackingLabel: string | null;
  onApply: (from: YMD, to: YMD) => void;
  onClose: () => void;
}

export function RangeSheet(p: RangeSheetProps) {
  return (
    <Sheet open={p.open} onClose={p.onClose} testID="range-sheet">
      {p.open ? <RangeBody {...p} /> : null}
    </Sheet>
  );
}

export function RangeBody({ from: f0, to: t0, now, trackingLabel, onApply, onClose }: RangeSheetProps) {
  const t = useTheme();
  const today = istParts(now);
  const [from, setFrom] = useState<YMD>(f0);
  const [to, setTo] = useState<YMD>(t0);
  const [editing, setEditing] = useState<'from' | 'to'>('from');
  const [view, setView] = useState({ y: t0.y, m: t0.m });
  const atNow = view.y === today.y && view.m === today.m;

  const pick = (d: YMD) => {
    if (editing === 'from') {
      setFrom(d);
      if (compareYmd(d, to) > 0) setTo(d);
      setEditing('to');
    } else if (compareYmd(d, from) < 0) {
      setFrom(d);
      setTo(from);
      setEditing('from');
    } else {
      setTo(d);
      setEditing('from');
    }
  };

  const cells = calendarCells(view.y, view.m);
  return (
    <View style={{ gap: 16 }} testID="range-form">
      <SheetTitle title={R.title} sub={R.sub(ymdLabel(from), ymdLabel(to))} onClose={onClose} />
      <View style={styles.boxes}>
        {(['from', 'to'] as const).map((k) => {
          const on = editing === k;
          return (
            <Pressable
              key={k}
              onPress={() => setEditing(k)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={[
                styles.box,
                {
                  borderColor: on ? t.c.brand : t.c.border,
                  borderWidth: on ? 1.5 : 1,
                  backgroundColor: on ? t.c.brandSoft : t.c.surface,
                },
              ]}
              testID={`range-${k}`}
            >
              <AppText variant="caption" color="sub">
                {k === 'from' ? R.from : R.to}
              </AppText>
              <AppText weight="semibold">{ymdLabel(k === 'from' ? from : to)}</AppText>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.head}>
        <Pressable
          onPress={() => setView(addMonthsYM(view.y, view.m, -1))}
          accessibilityRole="button"
          accessibilityLabel={R.prev}
          style={styles.nav}
          testID="range-prev"
        >
          <Icon name="chevL" size={20} />
        </Pressable>
        <AppText variant="section">{monthLabel(toMonthKey(view.y, view.m))}</AppText>
        <Pressable
          onPress={() => setView(addMonthsYM(view.y, view.m, 1))}
          disabled={atNow}
          accessibilityRole="button"
          accessibilityLabel={R.next}
          style={[styles.nav, { opacity: atNow ? 0.35 : 1 }]}
          testID="range-next"
        >
          <Icon name="chevR" size={20} />
        </Pressable>
      </View>
      <View>
        <View style={styles.grid}>
          {R.weekdays.map((w, i) => (
            <View key={i} style={styles.wd}>
              <AppText variant="caption" color="muted">
                {w}
              </AppText>
            </View>
          ))}
        </View>
        <View style={styles.grid}>
          {cells.map((d, i) => {
            if (d === null) return <View key={`e${i}`} style={styles.cell} />;
            const day: YMD = { y: view.y, m: view.m, d };
            const fut = compareYmd(day, today) > 0;
            const inR = compareYmd(day, from) >= 0 && compareYmd(day, to) <= 0;
            const isFrom = compareYmd(day, from) === 0;
            const isTo = compareYmd(day, to) === 0;
            const edge = isFrom || isTo;
            return (
              <View key={d} style={styles.cell}>
                {inR && !(isFrom && isTo) ? (
                  <View
                    style={[
                      styles.band,
                      { backgroundColor: t.c.brandSoft, left: isFrom ? '50%' : 0, right: isTo ? '50%' : 0 },
                    ]}
                  />
                ) : null}
                <Pressable
                  onPress={() => pick(day)}
                  disabled={fut}
                  accessibilityRole="button"
                  accessibilityLabel={ymdLabel(day)}
                  accessibilityState={{ selected: edge, disabled: fut }}
                  style={[styles.day, edge && { backgroundColor: t.c.brand }, fut && { opacity: 0.4 }]}
                  testID={`range-day-${d}`}
                >
                  <AppText
                    weight={edge ? 'bold' : 'medium'}
                    color={edge ? 'onBrand' : fut ? 'muted' : 'ink'}
                    style={{ fontSize: 14 }}
                  >
                    {String(d)}
                  </AppText>
                </Pressable>
              </View>
            );
          })}
        </View>
      </View>
      <View style={styles.note}>
        <Icon name="info" size={14} color="muted" />
        <AppText variant="caption" weight="regular" color="muted" style={{ flex: 1 }}>
          {R.note(trackingLabel)}
        </AppText>
      </View>
      <Button
        label={R.apply(dayCount(from, to))}
        icon="check"
        onPress={() => onApply(from, to)}
        testID="range-apply"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  boxes: { flexDirection: 'row', gap: 10 },
  box: { flex: 1, gap: 2, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  nav: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  wd: { width: `${100 / 7}%`, alignItems: 'center', paddingBottom: 6 },
  cell: { width: `${100 / 7}%`, height: 40, alignItems: 'center', justifyContent: 'center' },
  band: { position: 'absolute', top: 4, bottom: 4 },
  day: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  note: { flexDirection: 'row', gap: 6, alignItems: 'flex-start' },
});
