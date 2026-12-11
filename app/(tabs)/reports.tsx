/**
 * Screen 8: Reports and backup.
 * 8A statement builder (period, accounts, borrowed settlements, sort, CSV / PDF, live preview),
 * 8C custom range, 8D before-tracking empty state, 8E Android share sheet, 8F / 8G backup.
 * Files are made on the phone and only leave it through a folder or app the user picks.
 */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { strToU8 } from 'fflate';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Rect } from 'react-native-svg';

import { AppText, Button, Card, Chip, Icon, Segmented, Tile, Toggle, useToast } from '@/components';
import type { IconName } from '@/components/iconNames';
import { OptionSheet } from '@/components/OptionSheet';
import { BackupSheet } from '@/components/reports/BackupSheet';
import { RangeSheet } from '@/components/reports/RangeSheet';
import { RestoreSheet } from '@/components/reports/RestoreSheet';
import { copy } from '@/copy';
import { useDb, useDbRestart } from '@/db/DbProvider';
import { listAccounts, loadRows } from '@/db/queries/ledger';
import { firstTxTs, loadSettlements } from '@/db/queries/reports';
import { getSettings, setSetting } from '@/db/queries/settings';
import { formatDate, formatTimeIST, monthKeyOf, nowMs, toMonthKey } from '@/domain/dates';
import { formatBytes } from '@/domain/files';
import { accountShort } from '@/domain/ledger';
import { formatINR } from '@/domain/money';
import {
  approxKb,
  approxPdfKb,
  buildCsv,
  defaultPeriod,
  filterByAccounts,
  monthChoices,
  periodLabel,
  periodRange,
  preview,
  sortRows,
  statementHtml,
  statementName,
  yearChoices,
  ymdLabel,
  type ReportFormat,
  type ReportMode,
  type ReportPeriod,
} from '@/domain/reports';
import {
  clearExportCache,
  fileSize,
  htmlToPdf,
  saveToFolder,
  shareFile,
  writeTemp,
} from '@/platform/files';
import { useDataStore } from '@/state/dataStore';
import { useLockStore } from '@/state/lockStore';
import { useUiStore } from '@/state/uiStore';
import { buildTheme, HERO, SCREEN_PAD, useTheme } from '@/theme';

const P = copy.reports;
const MIME: Record<ReportFormat, string> = { csv: 'text/csv', pdf: 'application/pdf' };

export default function Reports() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const opened = useDb();
  const { db } = opened;
  const restart = useDbRestart();
  const toast = useToast();
  const version = useDataStore((s) => s.version);
  const masked = useUiStore((s) => s.masked);
  const toggleMasked = useUiStore((s) => s.toggleMasked);

  const [now] = useState(() => Date.now());
  const [period, setPeriod] = useState<ReportPeriod>(() => defaultPeriod(now));
  const [sheet, setSheet] = useState<'range' | 'year' | 'backup' | 'restore' | null>(null);
  const [fmt, setFmt] = useState<ReportFormat>('csv');
  const [desc, setDesc] = useState(false);
  const [withBorrowed, setWithBorrowed] = useState(true);
  const [busy, setBusy] = useState(false);

  const base = useMemo(() => {
    void version;
    const settings = getSettings(db);
    const first = firstTxTs(db);
    const act = settings.activation_ts;
    return {
      settings,
      accounts: listAccounts(db),
      firstTs: act === null ? first : first === null ? act : Math.min(act, first),
      size: fileSize(opened.sqlite?.databasePath),
    };
  }, [db, opened.sqlite, version]);
  const [selected, setSelected] = useState<Set<number>>(() => new Set(base.accounts.map((a) => a.id)));
  const allOn = base.accounts.every((a) => selected.has(a.id));

  const report = useMemo(() => {
    void version;
    const range = periodRange(period);
    const rows = sortRows(filterByAccounts(loadRows(db, range), selected, allOn), desc);
    const settlements = withBorrowed && selected.size > 0 ? loadSettlements(db, range) : [];
    if (desc) settlements.reverse();
    return { range, rows, settlements, pv: preview(rows, settlements) };
  }, [db, period, selected, allOn, desc, withBorrowed, version]);

  const label = periodLabel(period);
  const name = statementName(period, fmt);
  const csv = useMemo(
    () => (fmt === 'csv' ? buildCsv(report.rows, report.settlements, label) : ''),
    [fmt, report, label],
  );
  const kb = fmt === 'csv' ? approxKb(strToU8(csv).length) : approxPdfKb(report.pv.count);
  const has = report.pv.count > 0;
  const act = base.settings.activation_ts;

  const setMode = (mode: ReportMode) => setPeriod((p) => ({ ...p, mode }));
  const toggleAcc = (id: number) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const accountsLabel = allOn
    ? 'All accounts'
    : base.accounts
        .filter((a) => selected.has(a.id))
        .map((a) => accountShort(a))
        .join(', ');

  const makeFile = async (): Promise<string | Uint8Array> => {
    if (fmt === 'csv') return csv;
    const day = buildTheme(t.name, 'day');
    return htmlToPdf(
      statementHtml(
        {
          period: label,
          accounts: accountsLabel,
          generatedAt: nowMs(),
          rows: report.rows,
          settlements: report.settlements,
        },
        {
          ink: day.c.ink,
          sub: day.c.sub,
          muted: day.c.muted,
          border: day.c.border,
          subtle: day.c.subtle,
          brand: day.c.brand,
          inc: day.c.inc,
          exp: day.c.exp,
          chart: day.chart,
        },
      ),
    );
  };

  const download = async () => {
    if (!has || busy) return;
    setBusy(true);
    try {
      const data = await makeFile();
      const dir = await saveToFolder(base.settings.export_dir_uri, name, MIME[fmt], data);
      if (!dir) toast.show(P.saveCancelled);
      else {
        setSetting(db, 'export_dir_uri', dir);
        toast.show(P.saved(name));
      }
    } catch {
      toast.show(P.saveFailed);
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    if (!has || busy) return;
    setBusy(true);
    try {
      await clearExportCache();
      await shareFile(writeTemp(name, await makeFile()), MIME[fmt], P.shareTitle);
    } catch {
      toast.show(P.shareFailed);
    } finally {
      setBusy(false);
    }
  };

  const lastBackup = base.settings.last_backup_ts;
  const trackingLabel = act === null ? null : `${formatDate(act)}, ${formatTimeIST(act)}`;

  return (
    <View style={[styles.root, { backgroundColor: t.c.canvas, paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={styles.scroll} testID="reports">
        {/* Header */}
        <View style={styles.header}>
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel={P.back}
            style={styles.iconBtn}
            testID="reports-back"
          >
            <Icon name="chevL" size={24} />
          </Pressable>
          <AppText variant="title" style={styles.flex1}>
            {P.title}
          </AppText>
          <Pressable
            onPress={toggleMasked}
            accessibilityRole="button"
            accessibilityLabel={masked ? copy.home.unmask : copy.home.mask}
            style={[styles.iconBtn, masked && { backgroundColor: t.c.brandSoft }]}
            testID="reports-eye"
          >
            <Icon name={masked ? 'eyeOff' : 'eye'} size={22} color={masked ? 'link' : 'ink'} />
          </Pressable>
        </View>

        {/* 8A statement */}
        <Card style={styles.card}>
          <View style={styles.rowGap12}>
            <Tile icon="fileDown" size={40} iconSize={20} radius={12} />
            <View style={styles.flex1}>
              <AppText variant="section">{P.statement}</AppText>
              <AppText variant="caption" weight="regular" color="sub">
                {P.statementSub}
              </AppText>
            </View>
          </View>
          <Segmented
            items={[
              { value: 'month', label: P.modes.month },
              { value: 'year', label: P.modes.year },
              { value: 'custom', label: P.modes.custom },
            ]}
            value={period.mode}
            onChange={setMode}
            testID="reports-mode"
          />

          {period.mode === 'month' ? (
            <View style={{ gap: 10 }}>
              <View style={styles.between}>
                <AppText variant="caption" color="sub">
                  {P.month}
                </AppText>
                <Pressable
                  onPress={() => setSheet('year')}
                  accessibilityRole="button"
                  style={[styles.yearPill, { backgroundColor: t.c.subtle }]}
                  testID="reports-year-pill"
                >
                  <AppText variant="caption">{String(period.year)}</AppText>
                  <Icon name="chevD" size={14} />
                </Pressable>
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.bleed}
                contentContainerStyle={styles.hs}
              >
                {monthChoices(period.year, now).map((m) => (
                  <View key={m.key} style={{ opacity: m.disabled ? 0.4 : 1 }}>
                    <Chip
                      label={m.label}
                      on={period.month === m.key}
                      onPress={m.disabled ? undefined : () => setPeriod((p) => ({ ...p, month: m.key }))}
                      testID={`reports-month-${m.key}`}
                    />
                  </View>
                ))}
              </ScrollView>
            </View>
          ) : period.mode === 'year' ? (
            <View style={{ gap: 10 }}>
              <AppText variant="caption" color="sub">
                {P.year}
              </AppText>
              <View style={styles.wrap}>
                {yearChoices(base.firstTs, now).map((y) => (
                  <View key={y.year} style={{ opacity: y.before ? 0.45 : 1 }}>
                    <Chip
                      label={y.before ? `${y.year} · ${P.beforeTracking}` : String(y.year)}
                      on={period.year === y.year}
                      onPress={y.before ? undefined : () => setPeriod((p) => ({ ...p, year: y.year }))}
                      testID={`reports-year-${y.year}`}
                    />
                  </View>
                ))}
              </View>
            </View>
          ) : (
            <View style={styles.rowGap10}>
              {(['from', 'to'] as const).map((k) => (
                <Pressable
                  key={k}
                  onPress={() => setSheet('range')}
                  accessibilityRole="button"
                  style={[styles.flex1, { gap: 8 }]}
                  testID={`reports-${k}`}
                >
                  <AppText variant="caption" color="sub">
                    {k === 'from' ? P.from : P.to}
                  </AppText>
                  <View style={[styles.dateBox, { backgroundColor: t.c.subtle, borderColor: t.c.border }]}>
                    <Icon name="cal" size={18} color="muted" />
                    <AppText numberOfLines={1} style={styles.flex1}>
                      {ymdLabel(period[k])}
                    </AppText>
                  </View>
                </Pressable>
              ))}
            </View>
          )}

          <View style={[styles.rule, { backgroundColor: t.c.border }]} />

          {/* Accounts */}
          <View style={{ gap: 10 }}>
            <View style={styles.between}>
              <AppText variant="caption" color="sub">
                {P.accounts}
              </AppText>
              <Pressable
                onPress={() =>
                  setSelected(allOn ? new Set() : new Set(base.accounts.map((a) => a.id)))
                }
                accessibilityRole="button"
                hitSlop={8}
                testID="reports-all"
              >
                <AppText variant="caption" color="link" weight="semibold">
                  {allOn ? P.clearAll : P.selectAll}
                </AppText>
              </Pressable>
            </View>
            <View style={styles.wrap}>
              {base.accounts.map((a) => {
                const on = selected.has(a.id);
                const icon: IconName = on ? 'check' : a.type === 'bank' ? 'bank' : a.type === 'card' ? 'card' : 'cash';
                return (
                  <Chip
                    key={a.id}
                    label={accountShort(a)}
                    icon={icon}
                    on={on}
                    onPress={() => toggleAcc(a.id)}
                    testID={`reports-acc-${a.id}`}
                  />
                );
              })}
            </View>
          </View>

          <Pressable
            onPress={() => setWithBorrowed((v) => !v)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: withBorrowed }}
            style={styles.rowGap12}
            testID="reports-borrowed"
          >
            <View
              style={[
                styles.check,
                withBorrowed
                  ? { backgroundColor: t.c.brand }
                  : { borderWidth: 1.5, borderColor: t.c.strong },
              ]}
            >
              {withBorrowed ? <Icon name="check" size={14} color="onBrand" /> : null}
            </View>
            <View style={styles.flex1}>
              <AppText weight="medium">{P.borrowed}</AppText>
              <AppText variant="caption" weight="regular" color="muted">
                {P.borrowedSub}
              </AppText>
            </View>
          </Pressable>

          <View style={[styles.sortRow, { backgroundColor: t.c.subtle }]}>
            <Icon name={desc ? 'down' : 'up'} size={18} color="sub" />
            <View style={styles.flex1}>
              <AppText weight="semibold">{desc ? P.sortDesc : P.sortAsc}</AppText>
              <AppText variant="caption" weight="regular" color="sub">
                {desc ? P.sortDescSub : P.sortAscSub}
              </AppText>
            </View>
            <Toggle value={desc} onChange={setDesc} accessibilityLabel={P.sortA11y} testID="reports-sort" />
          </View>

          {/* Format */}
          <View style={{ gap: 10 }}>
            <AppText variant="caption" color="sub">
              {P.format}
            </AppText>
            <View style={styles.rowGap10}>
              {(['csv', 'pdf'] as const).map((k) => {
                const on = fmt === k;
                const f = P.formats[k];
                return (
                  <Pressable
                    key={k}
                    onPress={() => setFmt(k)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    style={[
                      styles.fmt,
                      {
                        borderWidth: on ? 2 : 1,
                        borderColor: on ? t.c.brand : t.c.border,
                        backgroundColor: on ? t.c.brandSoft : t.c.surface,
                      },
                    ]}
                    testID={`reports-fmt-${k}`}
                  >
                    {k === 'csv' ? <CsvThumb /> : <PdfThumb />}
                    <View style={styles.fmtHead}>
                      <Icon name={k === 'csv' ? 'table' : 'note'} size={16} color={on ? 'link' : 'sub'} />
                      <AppText weight="bold">{f.title}</AppText>
                      <AppText variant="caption" color="sub">
                        {f.kind}
                      </AppText>
                    </View>
                    <AppText variant="caption" weight="regular" color="muted">
                      {f.body}
                    </AppText>
                    {on ? (
                      <View style={[styles.fmtTick, { backgroundColor: t.c.brand }]}>
                        <Icon name="check" size={12} color="onBrand" />
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Live preview */}
          <View style={[styles.preview, { backgroundColor: t.c.insBg }]} testID="reports-preview">
            {has ? (
              <>
                <View style={styles.rowGap6}>
                  <Icon name="spark" size={14} color={{ raw: t.c.insAc }} />
                  <AppText variant="caption" style={{ color: t.c.insInk, opacity: 0.85 }}>
                    {P.livePreview(label)}
                  </AppText>
                </View>
                <View style={styles.rowGap8}>
                  <Stat label={P.matches} value={P.txns(report.pv.count)} color={t.c.insInk} ink={t.c.insInk} testID="reports-count" />
                  <Stat
                    label={P.income}
                    value={formatINR(report.pv.summary.income, { masked, sign: 'plus' })}
                    color={HERO.inc}
                    ink={t.c.insInk}
                    testID="reports-income"
                  />
                  <Stat
                    label={P.spent}
                    value={formatINR(report.pv.summary.spent, { masked, sign: 'minus' })}
                    color={HERO.exp}
                    ink={t.c.insInk}
                    testID="reports-spent"
                  />
                </View>
                <AppText variant="caption" weight="regular" style={{ color: t.c.insInk, opacity: 0.7 }} testID="reports-file">
                  {P.fileLine(name, kb, report.pv.settlements)}
                </AppText>
              </>
            ) : (
              <View style={[styles.rowGap10, { alignItems: 'flex-start' }]} testID="reports-empty">
                <Icon name="info" size={18} color={{ raw: t.c.insAc }} />
                <View style={[styles.flex1, { gap: 4 }]}>
                  <AppText weight="semibold" style={{ color: t.c.insInk }}>
                    {selected.size === 0 ? P.pickAccount : P.noTx(label)}
                  </AppText>
                  <AppText variant="caption" weight="regular" style={{ color: t.c.insInk, opacity: 0.75 }}>
                    {selected.size === 0
                      ? P.pickAccountSub
                      : act !== null && report.range.start < act && trackingLabel
                        ? P.noTxTracking(trackingLabel)
                        : P.noTxManual}
                  </AppText>
                </View>
              </View>
            )}
          </View>

          <View style={{ gap: 8 }}>
            {busy ? (
              <View style={styles.busy}>
                <ActivityIndicator color={t.c.brand} />
                <AppText color="sub">{P.working}</AppText>
              </View>
            ) : (
              <View style={styles.rowGap10}>
                <Button
                  label={P.download}
                  icon="dl"
                  onPress={() => void download()}
                  disabled={!has}
                  style={styles.flex1}
                  testID="reports-download"
                />
                <Pressable
                  onPress={() => void share()}
                  disabled={!has}
                  accessibilityRole="button"
                  accessibilityLabel={P.share}
                  style={[
                    styles.shareBtn,
                    { borderColor: t.c.strong, backgroundColor: t.c.surface, opacity: has ? 1 : 0.4 },
                  ]}
                  testID="reports-share"
                >
                  <Icon name="share" size={20} />
                </Pressable>
              </View>
            )}
            <AppText variant="caption" weight="regular" color="muted" align="center">
              {P.saveHint}
            </AppText>
          </View>
        </Card>

        {/* Backup */}
        <Card style={[styles.card, { gap: 14 }]}>
          <View style={[styles.rowGap12, { alignItems: 'flex-start' }]}>
            <Tile icon="key" size={40} iconSize={20} radius={12} bg="warnSoft" fg="warn" />
            <View style={[styles.flex1, { gap: 4 }]}>
              <AppText variant="section">{P.backupTitle}</AppText>
              <AppText variant="caption" weight="regular" color="sub">
                {P.backupBody}
              </AppText>
            </View>
          </View>
          <View
            style={[styles.lastBk, { backgroundColor: lastBackup ? t.c.incSoft : t.c.warnSoft }]}
            testID="reports-last-backup"
          >
            <Icon name={lastBackup ? 'checkCircle' : 'alert'} size={16} color={lastBackup ? 'inc' : 'warn'} />
            <AppText variant="caption" color={lastBackup ? 'inc' : 'warn'} style={styles.flex1}>
              {lastBackup
                ? P.lastBackup(
                    `${formatDate(lastBackup)}, ${formatTimeIST(lastBackup)}`,
                    base.settings.last_backup_size ? formatBytes(base.settings.last_backup_size) : '',
                  )
                : P.noBackup}
            </AppText>
          </View>
          <View style={styles.rowGap10}>
            <Button
              label={P.exportBackup.replace('\n', ' ')}
              icon="lock"
              onPress={() => setSheet('backup')}
              style={styles.flex1}
              testID="reports-backup"
            />
            <Button
              label={P.restore.replace('\n', ' ')}
              icon="upload"
              variant="secondary"
              onPress={() => setSheet('restore')}
              style={styles.flex1}
              testID="reports-restore"
            />
          </View>
        </Card>
        <View style={[styles.rowGap6, { justifyContent: 'center' }]}>
          <Icon name="database" size={14} color="muted" />
          <AppText variant="caption" weight="regular" color="muted">
            {P.storage(formatBytes(base.size))}
          </AppText>
        </View>
      </ScrollView>

      <OptionSheet
        open={sheet === 'year'}
        title={P.year}
        options={yearChoices(base.firstTs, now)
          .filter((y) => !y.before)
          .map((y) => ({ value: y.year, label: String(y.year) }))}
        value={period.year}
        onPick={(y) => {
          const cur = monthKeyOf(now);
          const m = Number(period.month.slice(5));
          const key = toMonthKey(y, m);
          setPeriod((p) => ({ ...p, year: y, month: key > cur ? cur : key }));
          setSheet(null);
        }}
        onClose={() => setSheet(null)}
        testID="reports-year-sheet"
      />
      <RangeSheet
        open={sheet === 'range'}
        from={period.from}
        to={period.to}
        now={now}
        trackingLabel={trackingLabel}
        onApply={(from, to) => {
          setPeriod((p) => ({ ...p, mode: 'custom', from, to }));
          setSheet(null);
        }}
        onClose={() => setSheet(null)}
      />
      <BackupSheet open={sheet === 'backup'} onClose={() => setSheet(null)} />
      <RestoreSheet
        open={sheet === 'restore'}
        onClose={() => setSheet(null)}
        onRestored={() => {
          setSheet(null);
          toast.show(copy.restore.done);
          useLockStore.setState({ locked: false });
          restart();
          router.replace('/');
        }}
      />
    </View>
  );
}

function Stat({
  label,
  value,
  color,
  ink,
  testID,
}: {
  label: string;
  value: string;
  color: string;
  ink: string;
  testID?: string;
}) {
  return (
    <View style={[styles.flex1, { gap: 2 }]}>
      <AppText style={{ fontSize: 11, lineHeight: 14, color: ink, opacity: 0.7 }}>{label}</AppText>
      <AppText weight="bold" numberOfLines={1} style={{ fontSize: 15, color }} testID={testID}>
        {value}
      </AppText>
    </View>
  );
}

function CsvThumb() {
  const t = useTheme();
  return (
    <Svg width="100%" height={64} viewBox="0 0 120 64" preserveAspectRatio="none">
      <Rect width={120} height={64} rx={8} fill={t.c.subtle} />
      <Rect x={8} y={8} width={104} height={10} rx={2} fill={t.c.strong} />
      {[0, 1, 2, 3].map((i) =>
        [0, 1, 2].map((j) => (
          <Rect
            key={`${i}${j}`}
            x={8 + j * 36}
            y={23 + i * 9}
            width={j === 2 ? 22 : 30}
            height={5}
            rx={1.5}
            fill={j === 2 ? (i % 2 ? t.c.exp : t.c.inc) : t.c.muted}
            opacity={j === 2 ? 0.7 : 0.45}
          />
        )),
      )}
    </Svg>
  );
}

function PdfThumb() {
  const t = useTheme();
  const C = 2 * Math.PI * 10;
  let off = 0;
  return (
    <Svg width="100%" height={64} viewBox="0 0 120 64" preserveAspectRatio="none">
      <Rect width={120} height={64} rx={8} fill={t.c.subtle} />
      {[0, 1, 2].map((i) => (
        <Rect key={i} x={8 + i * 36} y={8} width={32} height={14} rx={3} fill={t.c.surface} />
      ))}
      {[t.c.inc, t.c.exp, t.c.link].map((c, i) => (
        <Rect key={`k${i}`} x={12 + i * 36} y={13} width={16} height={4} rx={1} fill={c} opacity={0.75} />
      ))}
      {[0.3, 0.22, 0.18, 0.3].map((v, i) => {
        const el = (
          <Circle
            key={`p${i}`}
            cx={26}
            cy={44}
            r={10}
            fill="none"
            stroke={t.chart[i]}
            strokeWidth={6}
            strokeDasharray={`${(v * C).toFixed(1)} ${C}`}
            strokeDashoffset={-off * C}
            rotation={-90}
            origin="26, 44"
          />
        );
        off += v;
        return el;
      })}
      {[0, 1, 2, 3].map((i) => (
        <Rect key={`l${i}`} x={46} y={31 + i * 7} width={i % 2 ? 52 : 66} height={4} rx={1.5} fill={t.c.muted} opacity={0.45} />
      ))}
    </Svg>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: SCREEN_PAD, paddingBottom: 48, gap: 18 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: -10 },
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  flex1: { flex: 1, minWidth: 0 },
  card: { padding: 16, gap: 18 },
  rowGap6: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowGap8: { flexDirection: 'row', gap: 8 },
  rowGap10: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowGap12: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  yearPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 30,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  bleed: { marginHorizontal: -16 },
  hs: { paddingHorizontal: 16, gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dateBox: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  rule: { height: 1, marginHorizontal: -16 },
  check: { width: 22, height: 22, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  sortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  fmt: { flex: 1, gap: 8, padding: 10, borderRadius: 16 },
  fmtHead: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  fmtTick: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  preview: { gap: 12, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16 },
  busy: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, height: 52 },
  shareBtn: {
    width: 52,
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lastBk: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12 },
});
