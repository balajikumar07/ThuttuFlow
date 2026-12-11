/**
 * Screen 7: Profile, career timeline and settings (from the Home avatar).
 * The career timeline is append-only: past roles are read-only and are never edited here.
 * Every amount goes through <Money>, so the eye hides the salaries too.
 */
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Badge, Card, Icon, Money, Pattern, Segmented, Tile, Toggle } from '@/components';
import { LimitsSheet } from '@/components/accounts/LimitsSheet';
import { ThemeCard } from '@/components/onboarding/ThemeCard';
import { AddPill, Chevron, SettingGroup, SettingRow } from '@/components/profile/parts';
import { AutoLockSheet, EraseSheet, NameSheet } from '@/components/profile/ProfileSheets';
import { RoleSheet } from '@/components/profile/RoleSheet';
import { useToast } from '@/components/Toast';
import { requestSmsPermission } from '@/platform/smsPermission';
import { applyUpiTagging } from '@/platform/smsNative';
import { copy } from '@/copy';
import { useDb } from '@/db/DbProvider';
import { getBudgets } from '@/db/queries/accounts';
import { loadRows } from '@/db/queries/ledger';
import { listIgnored, listManagedCategories, listRoles, listRules } from '@/db/queries/profile';
import { getSettings, setSetting } from '@/db/queries/settings';
import type { SettingKey, Settings } from '@/db/settingsKeys';
import {
  currentRole,
  durationLabel,
  monogram,
  roleMonths,
  salaryGrowth,
  sortRoles,
  totalExperience,
  type Role,
} from '@/domain/career';
import { formatDateTimeIST, monthKeyOf, monthLabel, monthRange, nowMs } from '@/domain/dates';
import { formatBytes } from '@/domain/files';
import { spendByCategory } from '@/domain/home';
import { fileSize } from '@/platform/files';
import { askBiometric, biometricReady } from '@/security/deviceAuth';
import { useDataStore } from '@/state/dataStore';
import { useLockStore } from '@/state/lockStore';
import { useUiStore } from '@/state/uiStore';
import { HERO, ON_PATTERN, SCREEN_PAD, useTheme } from '@/theme';
import type { ModeSetting } from '@/theme/tokens';

const P = copy.profile;
const R = P.rows;

export default function Profile() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const opened = useDb();
  const { db } = opened;
  const toast = useToast();
  const version = useDataStore((s) => s.version);
  const bump = useDataStore((s) => s.bump);
  const masked = useUiStore((s) => s.masked);
  const toggleMasked = useUiStore((s) => s.toggleMasked);
  const setMasked = useUiStore((s) => s.setMasked);
  const theme = useUiStore((s) => s.theme);
  const mode = useUiStore((s) => s.mode);
  const setTheme = useUiStore((s) => s.setTheme);
  const setMode = useUiStore((s) => s.setMode);
  const setAuthBusy = useLockStore((s) => s.setAuthBusy);
  const [now] = useState(() => Date.now());
  const nowMonth = monthKeyOf(now);
  const [sheet, setSheet] = useState<'name' | 'role' | 'autolock' | 'erase' | 'limits' | null>(
    null,
  );

  const data = useMemo(() => {
    void version;
    const st = getSettings(db);
    const roles = sortRoles(listRoles(db));
    const rules = listRules(db);
    const ignored = listIgnored(db);
    const spent = new Map(
      spendByCategory(loadRows(db, monthRange(nowMonth)), 'all').map((c) => [
        c.categoryId,
        c.paise,
      ]),
    );
    return {
      st,
      roles,
      current: currentRole(roles),
      rules,
      senders: ignored.filter((i) => i.type === 'sender').length,
      keywords: ignored.filter((i) => i.type === 'keyword').length,
      expenseCats: listManagedCategories(db, 'expense').length,
      extraCats: listManagedCategories(db, 'extra').length,
      limits: getBudgets(db).size,
      spent,
      size: fileSize(opened.sqlite?.databasePath),
    };
  }, [db, nowMonth, opened.sqlite, version]);

  const { st, roles, current } = data;
  const growth = salaryGrowth(roles);
  const name = st.profile_name;
  const appVersion = Constants.expoConfig?.version ?? '1.0.0';

  const set = <K extends SettingKey>(key: K, value: Settings[K]) => {
    setSetting(db, key, value);
    bump();
  };

  const toggleBio = async (next: boolean) => {
    if (next) {
      if (!(await biometricReady())) {
        toast.show(R.bioNone);
        return;
      }
      setAuthBusy(true);
      const ok = await askBiometric(R.bioPrompt, copy.lock.bioCancel);
      setAuthBusy(false);
      if (!ok) return;
    }
    set('biometric_enabled', next);
  };

  const toggleSms = (next: boolean) => {
    const S = P.smsPause;
    if (!next) {
      Alert.alert(S.title, S.body, [
        { text: S.cancel, style: 'cancel' },
        { text: S.pause, onPress: () => set('sms_enabled', false) },
      ]);
      return;
    }
    Alert.alert(S.resumeTitle, S.resumeBody, [
      { text: S.cancel, style: 'cancel' },
      {
        text: S.resume,
        onPress: () => {
          void (async () => {
            if ((await requestSmsPermission()) === 'denied') {
              toast.show(S.denied);
              return;
            }
            // Resuming never reads the SMS that arrived while paused.
            const now = nowMs();
            setSetting(db, 'sms_checkpoint_ts', now);
            setSetting(db, 'sms_floor_ts', now);
            set('sms_enabled', true);
          })();
        },
      },
    ]);
  };

  const toggleHideOnOpen = (next: boolean) => {
    set('mask_default', next);
    setMasked(next);
  };

  const ruleEg = data.rules[0] ? `${data.rules[0].keyword} → ${data.rules[0].category}` : '';
  const lastBackup = st.last_backup_ts ? formatDateTimeIST(st.last_backup_ts) : null;

  return (
    <View style={[styles.root, { backgroundColor: t.c.canvas }]}>
      <ScrollView
        testID="profile"
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel={P.back}
            style={styles.iconBtn}
            testID="profile-back"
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
            style={[styles.iconBtn, styles.round, masked && { backgroundColor: t.c.brandSoft }]}
            testID="profile-eye"
          >
            <Icon name={masked ? 'eyeOff' : 'eye'} size={22} color={masked ? 'link' : 'ink'} />
          </Pressable>
        </View>

        {/* Hero */}
        <View
          style={[styles.hero, { backgroundColor: t.c.brand, boxShadow: HERO.shadow }]}
          testID="profile-hero"
        >
          <Pattern kind="hero" />
          <View style={styles.heroInner}>
            <View style={styles.rowGap14}>
              <View
                style={[
                  styles.monogram,
                  { backgroundColor: ON_PATTERN.glassBg, borderColor: ON_PATTERN.glassBorder },
                ]}
              >
                {name ? (
                  <AppText style={styles.monoText}>{monogram(name)}</AppText>
                ) : (
                  <Icon name="user" size={26} color={{ raw: ON_PATTERN.ink }} />
                )}
              </View>
              <View style={styles.flex1}>
                <AppText
                  style={[styles.name, { color: ON_PATTERN.ink }]}
                  numberOfLines={1}
                  testID="profile-name"
                >
                  {name || P.addName}
                </AppText>
                <AppText
                  variant="caption"
                  style={{ color: ON_PATTERN.ink, opacity: 0.92, fontSize: 13 }}
                  numberOfLines={1}
                >
                  {current ? current.title : P.noRole}
                </AppText>
                {current ? (
                  <AppText
                    variant="caption"
                    weight="regular"
                    style={{ color: ON_PATTERN.ink, opacity: 0.78 }}
                    numberOfLines={1}
                  >
                    {P.at(current.company)}
                  </AppText>
                ) : null}
              </View>
              <Pressable
                onPress={() => setSheet('name')}
                accessibilityRole="button"
                accessibilityLabel={P.editName}
                style={[styles.editBtn, { backgroundColor: HERO.pill }]}
                testID="profile-edit-name"
              >
                <Icon name="pencil" size={18} color={{ raw: ON_PATTERN.ink }} />
              </Pressable>
            </View>
            <View style={styles.rowGap6}>
              <Icon name="shield" size={14} color={{ raw: ON_PATTERN.ink }} />
              <AppText
                variant="caption"
                weight="regular"
                style={{ color: ON_PATTERN.ink, opacity: 0.85 }}
              >
                {P.onlyHere}
              </AppText>
            </View>
          </View>
        </View>

        {/* Metric pills */}
        <View style={styles.metrics}>
          <Card style={styles.metric}>
            <Tile icon="wallet" size={32} iconSize={16} bg="incSoft" fg="inc" radius={10} />
            <AppText variant="caption" weight="regular" color="sub" style={{ marginTop: 4 }}>
              {P.salary}
            </AppText>
            <View style={styles.rowBase}>
              {current ? (
                <Money
                  paise={current.monthlySalary}
                  sign="none"
                  weight="bold"
                  style={{ fontSize: 18, lineHeight: 24 }}
                  testID="profile-salary"
                />
              ) : (
                <AppText weight="bold" style={{ fontSize: 18 }}>
                  —
                </AppText>
              )}
              {current ? (
                <AppText variant="caption" weight="regular" color="muted">
                  {P.perMo}
                </AppText>
              ) : null}
            </View>
          </Card>
          <Card style={styles.metric}>
            <Tile icon="briefcase" size={32} iconSize={16} bg="brandSoft" fg="link" radius={10} />
            <AppText variant="caption" weight="regular" color="sub" style={{ marginTop: 4 }}>
              {P.experience}
            </AppText>
            <AppText weight="bold" style={{ fontSize: 18 }} testID="profile-experience">
              {roles.length ? durationLabel(totalExperience(roles, nowMonth)) : '—'}
            </AppText>
          </Card>
        </View>

        {/* Career journey */}
        <View style={{ gap: 12 }}>
          <View style={styles.between}>
            <View style={styles.flex1}>
              <AppText variant="section">{P.career}</AppText>
              <AppText variant="caption" weight="regular" color="muted">
                {P.careerSub}
              </AppText>
            </View>
            <AddPill label={P.addRole} onPress={() => setSheet('role')} testID="profile-add-role" />
          </View>
          <Card style={styles.timeline}>
            {roles.length === 0 ? (
              <AppText color="sub">{P.noRoles}</AppText>
            ) : (
              roles.map((r, i) => (
                <RoleRow
                  key={r.id}
                  role={r}
                  last={i === roles.length - 1}
                  months={roleMonths(r, nowMonth)}
                />
              ))
            )}
            {growth ? (
              <View
                style={[styles.growth, { backgroundColor: t.c.incSoft }]}
                testID="profile-growth"
              >
                <Icon name="trendUp" size={16} color="inc" />
                <AppText variant="caption" color="inc" style={styles.flex1}>
                  {P.growth(
                    t.masked ? '••%' : `${growth.pct >= 0 ? '+' : '−'}${Math.abs(growth.pct)}%`,
                    monthLabel(growth.since),
                  )}
                </AppText>
              </View>
            ) : null}
          </Card>
        </View>

        {/* Reports card */}
        <Pressable
          onPress={() => router.push('/reports')}
          accessibilityRole="button"
          testID="profile-reports"
        >
          <Card style={[styles.reportsCard, { borderColor: t.c.brand }]}>
            <Tile icon="fileDown" size={44} iconSize={22} bg="brand" fg="onBrand" radius={14} />
            <View style={styles.flex1}>
              <AppText variant="bodyStrong" weight="semibold">
                {P.reports}
              </AppText>
              <AppText variant="caption" weight="regular" color="sub">
                {P.reportsSub}
              </AppText>
            </View>
            <Icon name="chevR" size={20} color="muted" />
          </Card>
        </Pressable>

        <SettingGroup title={P.groups.appearance}>
          <View style={styles.appearance}>
            <View style={styles.themes}>
              <ThemeCard theme="ocean" on={theme === 'ocean'} onPress={() => setTheme('ocean')} />
              <ThemeCard
                theme="heritage"
                on={theme === 'heritage'}
                onPress={() => setTheme('heritage')}
              />
            </View>
            <Segmented<ModeSetting>
              testID="profile-mode"
              items={[
                { value: 'day', label: copy.onboarding.security.day, icon: 'sun' },
                { value: 'dark', label: copy.onboarding.security.dark, icon: 'moon' },
                { value: 'system', label: copy.onboarding.security.system, icon: 'phone' },
              ]}
              value={mode}
              onChange={setMode}
            />
            <View style={styles.rowGap6}>
              <Icon name="info" size={14} color="muted" />
              <AppText variant="caption" weight="regular" color="muted">
                {P.appliesNow}
              </AppText>
            </View>
          </View>
        </SettingGroup>

        <SettingGroup title={P.groups.security}>
          <SettingRow
            first
            icon="finger"
            label={R.bio}
            sub={R.bioSub}
            right={
              <Toggle
                value={st.biometric_enabled}
                onChange={(v) => void toggleBio(v)}
                accessibilityLabel={R.bio}
                testID="profile-bio"
              />
            }
          />
          <SettingRow
            icon="lock"
            label={R.autoLock}
            sub={R.autoLockSub}
            right={<Chevron value={R.autoLockValue[st.auto_lock]} />}
            onPress={() => setSheet('autolock')}
            testID="profile-autolock"
          />
          <SettingRow
            icon="keypad"
            label={R.changePin}
            right={<Chevron />}
            onPress={() => router.push('/change-pin')}
            testID="profile-change-pin"
          />
          <SettingRow
            icon="eyeOff"
            label={R.hideOnOpen}
            sub={R.hideOnOpenSub}
            right={
              <Toggle
                value={st.mask_default}
                onChange={toggleHideOnOpen}
                accessibilityLabel={R.hideOnOpen}
                testID="profile-hide-on-open"
              />
            }
          />
        </SettingGroup>

        <SettingGroup title={P.groups.sms}>
          <SettingRow
            first
            icon="calCheck"
            label={R.tracking}
            sub={
              st.activation_ts ? R.trackingSub(formatDateTimeIST(st.activation_ts)) : R.trackingNone
            }
            right={<Icon name="lock" size={16} color="muted" />}
            testID="profile-tracking"
          />
          <SettingRow
            icon="msg"
            label={R.autoSms}
            sub={R.autoSmsSub}
            right={
              <Toggle
                value={st.sms_enabled}
                onChange={toggleSms}
                accessibilityLabel={R.autoSms}
                testID="profile-sms"
              />
            }
          />
          <SettingRow
            icon="spark"
            label={R.rules}
            sub={R.rulesSub(data.rules.length, ruleEg)}
            right={<Chevron />}
            onPress={() => router.push('/rules')}
            testID="profile-rules"
          />
          <SettingRow
            icon="phone"
            label={R.upi}
            sub={R.upiSub}
            right={
              <Toggle
                value={st.upi_tagging}
                onChange={(v) => {
                  set('upi_tagging', v);
                  applyUpiTagging(v);
                }}
                accessibilityLabel={R.upi}
                testID="profile-upi"
              />
            }
          />
          <SettingRow
            icon="msgOff"
            label={R.ignored}
            sub={R.ignoredSub(data.senders, data.keywords)}
            right={<Chevron />}
            onPress={() => router.push('/ignored')}
            testID="profile-ignored"
          />
          <SettingRow
            icon="msg"
            label={R.smsTest}
            sub={R.smsTestSub}
            right={<Chevron />}
            onPress={() => router.push('/sms-test')}
            testID="profile-sms-test"
          />
        </SettingGroup>

        <SettingGroup title={P.groups.categories}>
          <SettingRow
            first
            icon="more"
            label={R.cats}
            sub={R.catsSub(data.expenseCats, data.extraCats)}
            right={
              <View style={styles.rowGap6}>
                <View style={styles.dots}>
                  {t.chart.slice(0, 4).map((c) => (
                    <View key={c} style={[styles.dot, { backgroundColor: c }]} />
                  ))}
                </View>
                <Icon name="chevR" size={18} color="muted" />
              </View>
            }
            onPress={() => router.push('/categories')}
            testID="profile-categories"
          />
          <SettingRow
            icon="target"
            label={R.limits}
            sub={R.limitsSub(data.limits)}
            right={<Chevron />}
            onPress={() => setSheet('limits')}
            testID="profile-limits"
          />
        </SettingGroup>

        <SettingGroup title={P.groups.data}>
          <SettingRow
            first
            icon="fileDown"
            label={R.reports}
            sub={R.reportsSub}
            right={<Chevron />}
            onPress={() => router.push('/reports')}
          />
          <SettingRow
            icon="key"
            label={R.backup}
            sub={R.backupSub(lastBackup)}
            right={<Chevron />}
            onPress={() => router.push('/reports')}
            testID="profile-backup"
          />
          <SettingRow
            icon="trash"
            label={R.erase}
            sub={R.eraseSub}
            danger
            onPress={() => setSheet('erase')}
            testID="profile-erase"
          />
        </SettingGroup>

        <View style={styles.footer}>
          <View style={styles.rowGap6}>
            <Icon name="database" size={14} color="sub" />
            <AppText variant="caption" color="sub" testID="profile-storage">
              {P.storage(formatBytes(data.size))}
            </AppText>
          </View>
          <AppText variant="caption" weight="regular" color="muted">
            {P.version(appVersion)}
          </AppText>
        </View>
      </ScrollView>

      <NameSheet open={sheet === 'name'} onClose={() => setSheet(null)} />
      <RoleSheet open={sheet === 'role'} current={current} onClose={() => setSheet(null)} />
      <AutoLockSheet
        open={sheet === 'autolock'}
        value={st.auto_lock}
        onPick={(v) => set('auto_lock', v)}
        onClose={() => setSheet(null)}
      />
      <EraseSheet open={sheet === 'erase'} onClose={() => setSheet(null)} />
      <LimitsSheet open={sheet === 'limits'} spent={data.spent} onClose={() => setSheet(null)} />
    </View>
  );
}

function RoleRow({ role, last, months }: { role: Role; last: boolean; months: number }) {
  const t = useTheme();
  const active = role.endMonth === null;
  return (
    <View style={styles.roleRow} testID={`role-${role.id}`}>
      <View style={styles.rail}>
        {active ? (
          <View
            style={[
              styles.dotActive,
              { backgroundColor: t.c.brand, boxShadow: `0 0 0 5px ${t.c.brandSoft}` },
            ]}
          />
        ) : (
          <View
            style={[styles.dotPast, { backgroundColor: t.c.surface, borderColor: t.c.strong }]}
          />
        )}
        {last ? null : (
          <View style={[styles.line, { backgroundColor: active ? t.c.brand : t.c.strong }]} />
        )}
      </View>
      <View style={[styles.roleBody, { paddingBottom: last ? 0 : 22 }]}>
        <View style={styles.roleTop}>
          <View style={styles.flex1}>
            <AppText variant="bodyStrong" weight="semibold" color={active ? 'ink' : 'sub'}>
              {role.title}
            </AppText>
            <AppText color={active ? 'ink' : 'sub'}>{role.company}</AppText>
          </View>
          {active ? (
            <Badge label={P.current} tone="inc" />
          ) : (
            <View style={styles.rowGap3}>
              <Icon name="lock" size={12} color="muted" />
              <AppText variant="caption" color="muted">
                {P.archived}
              </AppText>
            </View>
          )}
        </View>
        <View style={styles.rowGap8}>
          <AppText variant="caption" weight="regular" color="sub">
            {`${monthLabel(role.startMonth)} – ${role.endMonth ? monthLabel(role.endMonth) : P.present}`}
          </AppText>
          <Badge label={durationLabel(months)} />
        </View>
        <View style={styles.rowBase}>
          <Money
            paise={role.monthlySalary}
            sign="none"
            weight="bold"
            style={{
              fontSize: active ? 17 : 15,
              lineHeight: 22,
              color: active ? t.c.ink : t.c.sub,
            }}
          />
          <AppText variant="caption" weight="regular" color="muted">
            {P.perMonth + (active ? '' : P.recorded)}
          </AppText>
        </View>
        {role.note ? (
          <View style={styles.rowGap6}>
            <Icon name="note" size={13} color="muted" />
            <AppText
              variant="caption"
              weight="regular"
              color="muted"
              style={[styles.flex1, { fontStyle: 'italic' }]}
            >
              {role.note}
            </AppText>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: SCREEN_PAD, paddingBottom: 130, gap: 20 },
  flex1: { flex: 1, minWidth: 0 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: -10, height: 52 },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  round: { borderRadius: 22 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  rowGap3: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  rowGap6: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowGap8: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowGap14: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  rowBase: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  hero: { borderRadius: 24, overflow: 'hidden', minHeight: 150 },
  heroInner: { padding: 18, gap: 14 },
  monogram: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monoText: { color: ON_PATTERN.ink, fontSize: 22, lineHeight: 28, fontWeight: '700' },
  name: { fontSize: 20, lineHeight: 26, fontWeight: '700' },
  editBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  metrics: { flexDirection: 'row', gap: 12 },
  metric: { flex: 1, padding: 14, gap: 6 },
  timeline: { paddingTop: 18, paddingHorizontal: 16, paddingBottom: 16 },
  roleRow: { flexDirection: 'row', gap: 14 },
  rail: { width: 18, alignItems: 'center', paddingTop: 3 },
  dotActive: { width: 16, height: 16, borderRadius: 8 },
  dotPast: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, marginTop: 2 },
  line: { flex: 1, width: 2, marginTop: 8, borderRadius: 1 },
  roleBody: { flex: 1, gap: 6, minWidth: 0 },
  roleTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  growth: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 16,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  reportsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderWidth: 1.5,
  },
  appearance: { gap: 14, paddingVertical: 14 },
  themes: { flexDirection: 'row', gap: 12, alignItems: 'stretch' },
  dots: { flexDirection: 'row', gap: 3 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  footer: { alignItems: 'center', gap: 4 },
});
