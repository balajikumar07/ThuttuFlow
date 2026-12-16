/**
 * Screen 4: one Add sheet for Expense · Extra money · Transfer · Borrowed.
 * Rules live in src/domain/addEntry.ts (planAdd): transfers and card bills never count as
 * spending, borrowed money never counts as income or spending.
 */
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { copy } from '@/copy';
import { useDb } from '@/db/DbProvider';
import {
  addExtraSource,
  categoryUsage,
  findSmsMatch,
  linkExtraToSms,
  listAccounts,
  listCategories,
  saveAdd,
} from '@/db/queries/ledger';
import {
  entryDays,
  orderByUsage,
  planAdd,
  TOP_CATEGORIES,
  type AddDraft,
  type AddError,
  type AddTab,
  type BorrowPlan,
} from '@/domain/addEntry';
import { formatDayMonth, formatTimeIST, istParts, nowMs } from '@/domain/dates';
import { accountLong, accountShort, type AccountRef } from '@/domain/ledger';
import { applyAmountKey, formatAmountDraft, formatINR, parseAmountInput } from '@/domain/money';
import { useAddSheet } from '@/state/addSheetStore';
import { useDataStore } from '@/state/dataStore';
import { RADIUS, TYPE, useTheme } from '@/theme';
import type { ColorToken } from '@/theme/tokens';

import { AmountKeypad } from '../AmountKeypad';
import { AppText } from '../AppText';
import { Button } from '../Button';
import { Chip } from '../Chip';
import { DayPickerSheet } from '../DayPickerSheet';
import { Icon } from '../Icon';
import { isIconName, type IconName } from '../iconNames';
import { Input } from '../Input';
import { OptionSheet, type Option } from '../OptionSheet';
import { Segmented } from '../Segmented';
import { Sheet } from '../Sheet';
import { Tile } from '../Tile';
import { useToast } from '../Toast';
import { Toggle } from '../Toggle';

const A = copy.add;
const TONE: Record<AddTab, ColorToken> = { exp: 'exp', inc: 'inc', xfer: 'xfer', bor: 'warn' };
const SIGN: Record<AddTab, string> = { exp: '−', inc: '+', xfer: '', bor: '' };
const TAB_ICON: Record<AddTab, IconName> = { exp: 'minus', inc: 'plus', xfer: 'swap', bor: 'hour' };

function accountIcon(a: AccountRef | undefined): IconName {
  return a?.type === 'card' ? 'card' : a?.type === 'cash' ? 'cash' : 'bank';
}

export function AddEntrySheet() {
  const open = useAddSheet((s) => s.open);
  const hide = useAddSheet((s) => s.hide);
  const session = useAddSheet((s) => s.session);
  return (
    <Sheet open={open} onClose={hide} snapPoints={['94%']} bare testID="add-sheet">
      {open ? <AddBody key={session} /> : null}
    </Sheet>
  );
}

type Picker = 'day' | 'paid' | 'into' | 'from' | 'to' | 'cat' | 'source' | 'dueDay' | null;

export function AddBody() {
  const t = useTheme();
  const { db } = useDb();
  const toast = useToast();
  const bump = useDataStore((s) => s.bump);
  const hide = useAddSheet((s) => s.hide);
  const startTab = useAddSheet((s) => s.tab);
  const startCash = useAddSheet((s) => s.cash);
  const startCategory = useAddSheet((s) => s.categoryId);

  const [now] = useState(() => Date.now());
  const [catsVersion, setCatsVersion] = useState(0);
  const accounts = useMemo(() => listAccounts(db), [db]);
  const allCats = useMemo(() => {
    void catsVersion;
    return listCategories(db);
  }, [db, catsVersion]);
  const usage = useMemo(() => categoryUsage(db), [db]);
  const expenseCats = useMemo(
    () =>
      orderByUsage(
        allCats.filter((c) => c.kind === 'expense'),
        usage,
      ),
    [allCats, usage],
  );
  const sources = allCats.filter((c) => c.kind === 'extra');
  const cash = accounts.find((a) => a.type === 'cash');
  const banks = accounts.filter((a) => a.type === 'bank');
  const cardsList = accounts.filter((a) => a.type === 'card');
  const days = useMemo(() => entryDays(now), [now]);

  const [d, setD] = useState<AddDraft>(() => ({
    tab: startTab,
    amount: '',
    occurredAt: now,
    note: '',
    categoryId: startTab === 'exp' ? startCategory : null,
    accountId: startCash ? (cash?.id ?? null) : (cash?.id ?? banks[0]?.id ?? null),
    sourceId: startTab === 'inc' ? startCategory : null,
    xferType: cardsList.length > 0 ? 'bill' : 'self',
    fromId: banks[0]?.id ?? null,
    toId: cardsList[0]?.id ?? banks[1]?.id ?? cash?.id ?? null,
    lender: '',
    plan: 'this_month',
    dueDay: null,
    matchSms: true,
  }));
  const [error, setError] = useState<AddError | null>(null);
  const [picker, setPicker] = useState<Picker>(null);
  const [newSource, setNewSource] = useState('');
  const [sourceError, setSourceError] = useState(false);
  const [saving, setSaving] = useState(false);

  const set = (p: Partial<AddDraft>) => {
    setD((x) => ({ ...x, ...p }));
    setError(null);
  };
  const find = (id: number | null) => accounts.find((a) => a.id === id);

  const parsed = parseAmountInput(d.amount);
  const intoAcc = find(d.accountId);
  const match =
    d.tab === 'inc' && intoAcc?.type === 'bank' && parsed.ok
      ? findSmsMatch(db, intoAcc.id, parsed.paise, d.occurredAt)
      : null;

  const dayOffset = days.find((x) => x.at === d.occurredAt)?.offset ?? 0;
  const dayLabel = (offset: number, at: number) => {
    if (offset === 0) return `${A.today}, ${formatTimeIST(at)}`;
    if (offset === 1) return A.yesterday;
    const p = istParts(at);
    return formatDayMonth(p.y, p.m, p.d);
  };

  const errorText = (e: AddError): string =>
    e in copy.amount.errors
      ? copy.amount.errors[e as keyof typeof copy.amount.errors]
      : A.errors[e as keyof typeof A.errors];

  const save = () => {
    if (saving) return;
    const r = planAdd(d, accounts, now);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setSaving(true);
    try {
      const at = nowMs();
      const plan = r.plan;
      const amountText = formatINR(plan.amount);
      if (plan.table === 'transactions' && plan.kind === 'income' && match && d.matchSms) {
        linkExtraToSms(db, match.id, plan.categoryId as number, plan.note, at);
        toast.show(A.toast.linked);
      } else {
        saveAdd(db, plan, at);
        if (plan.table === 'borrowings') toast.show(A.toast.bor(amountText, plan.person));
        else if (plan.kind === 'expense')
          toast.show(
            A.toast.exp(
              `−${amountText}`,
              allCats.find((c) => c.id === plan.categoryId)?.name ?? '',
            ),
          );
        else if (plan.kind === 'income')
          toast.show(
            A.toast.inc(
              `+${amountText}`,
              allCats.find((c) => c.id === plan.categoryId)?.name ?? '',
            ),
          );
        else toast.show(A.toast.xfer(amountText));
      }
      bump();
      hide();
    } catch (e) {
      if (__DEV__) console.warn('[add] save failed', e);
      toast.show(A.failed);
      setSaving(false);
    }
  };

  const saveLabel =
    d.tab === 'xfer' ? (d.xferType === 'bill' ? A.save.bill : A.save.self) : A.save[d.tab];

  /* ---------- per-tab middles ---------- */
  const accountRow = (
    label: string,
    acc: AccountRef | undefined,
    onPress: () => void,
    testID: string,
  ) => (
    <Pressable onPress={onPress} accessibilityRole="button" style={styles.acctRow} testID={testID}>
      <Tile icon={accountIcon(acc)} size={36} iconSize={18} bg="subtle" fg="sub" radius={10} />
      <View style={styles.flex1}>
        <AppText variant="caption" color="sub">
          {label}
        </AppText>
        <AppText weight="semibold">{acc ? accountLong(acc) : A.choose}</AppText>
      </View>
      <Icon name="chevD" size={18} color="muted" />
    </Pressable>
  );

  const noteInput = (
    <View style={[styles.noteField, { backgroundColor: t.c.surface, borderColor: t.c.border }]}>
      <Icon name="note" size={18} color="muted" />
      <TextInput
        testID="add-note"
        value={d.note}
        onChangeText={(note) => set({ note })}
        placeholder={A.note}
        placeholderTextColor={t.c.muted}
        maxLength={140}
        style={[styles.flex1, TYPE.body, { color: t.c.ink, paddingVertical: 0 }]}
      />
    </View>
  );

  let mid: React.ReactNode = null;
  if (d.tab === 'exp') {
    const top = expenseCats.slice(0, TOP_CATEGORIES);
    const selectedHidden = d.categoryId !== null && !top.some((c) => c.id === d.categoryId);
    const moreCat = selectedHidden ? expenseCats.find((c) => c.id === d.categoryId) : undefined;
    mid = (
      <>
        <View style={styles.chipRow}>
          <Chip
            icon="cal"
            label={dayLabel(dayOffset, d.occurredAt)}
            onPress={() => setPicker('day')}
            testID="add-day"
          />
          <Chip
            icon="wallet"
            label={A.paidVia(intoAcc ? accountShort(intoAcc) : A.choose)}
            caret
            onPress={() => setPicker('paid')}
            testID="add-paid"
          />
        </View>
        <AppText variant="caption" color="sub" style={{ marginTop: 4 }}>
          {A.mostUsed}
        </AppText>
        <View style={styles.catGrid}>
          {top.map((c) => (
            <CatCell
              key={c.id}
              icon={isIconName(c.icon) ? c.icon : 'more'}
              label={c.name}
              on={d.categoryId === c.id}
              onPress={() => set({ categoryId: c.id })}
              testID={`add-cat-${c.id}`}
            />
          ))}
          <CatCell
            icon="more"
            label={moreCat ? moreCat.name : A.more}
            on={selectedHidden}
            onPress={() => setPicker('cat')}
            testID="add-cat-more"
          />
        </View>
        {noteInput}
      </>
    );
  } else if (d.tab === 'inc') {
    const intoOptions = accounts.filter((a) => a.type !== 'card');
    mid = (
      <>
        <AppText variant="caption" color="sub">
          {A.source}
        </AppText>
        <View style={styles.wrapRow}>
          {sources.map((s) => (
            <Chip
              key={s.id}
              label={s.name}
              on={d.sourceId === s.id}
              onPress={() => set({ sourceId: s.id })}
              testID={`add-src-${s.id}`}
            />
          ))}
          <Pressable
            onPress={() => setPicker('source')}
            accessibilityRole="button"
            style={[styles.addSource, { borderColor: t.c.strong }]}
            testID="add-src-new"
          >
            <Icon name="plus" size={14} color="link" />
            <AppText variant="caption" color="link">
              {A.addSource}
            </AppText>
          </Pressable>
        </View>
        <AppText variant="caption" color="sub" style={{ marginTop: 4 }}>
          {A.receivedInto}
        </AppText>
        {intoOptions.length <= 3 ? (
          <Segmented<string>
            testID="add-into"
            value={String(d.accountId ?? '')}
            onChange={(v) => set({ accountId: Number(v) })}
            items={intoOptions.map((a) => ({ value: String(a.id), label: accountShort(a) }))}
          />
        ) : (
          <Chip
            label={intoAcc ? accountShort(intoAcc) : A.choose}
            caret
            onPress={() => setPicker('into')}
          />
        )}
        {match ? (
          <View style={[styles.matchBox, { backgroundColor: t.c.brandSoft }]} testID="add-match">
            <Icon name="link" size={18} color="link" />
            <View style={styles.flex1}>
              <AppText variant="caption" weight="semibold">
                {A.match}
              </AppText>
              <AppText variant="caption" weight="regular" color="sub" style={{ fontSize: 11 }}>
                {A.matchSub(
                  `+${formatINR(parsed.ok ? parsed.paise : 0)}`,
                  accountShort(intoAcc ?? null),
                  formatTimeIST(match.occurredAt),
                )}
              </AppText>
            </View>
            <Toggle
              value={d.matchSms}
              onChange={(matchSms) => set({ matchSms })}
              accessibilityLabel={A.match}
            />
          </View>
        ) : null}
        {noteInput}
      </>
    );
  } else if (d.tab === 'xfer') {
    mid = (
      <>
        <Segmented<'self' | 'bill'>
          testID="add-xtype"
          value={d.xferType}
          onChange={(xferType) =>
            set({
              xferType,
              toId:
                xferType === 'bill'
                  ? (cardsList[0]?.id ?? null)
                  : (banks.find((b) => b.id !== d.fromId)?.id ?? cash?.id ?? null),
            })
          }
          items={[
            { value: 'self', label: A.selfTransfer },
            { value: 'bill', label: A.cardBill },
          ]}
        />
        <View style={[styles.xferCard, { borderColor: t.c.border, backgroundColor: t.c.surface }]}>
          {accountRow(A.from, find(d.fromId), () => setPicker('from'), 'add-from')}
          <View style={{ height: 1, backgroundColor: t.c.border }} />
          {accountRow(A.to, find(d.toId), () => setPicker('to'), 'add-to')}
          <Pressable
            onPress={() => set({ fromId: d.toId, toId: d.fromId })}
            accessibilityRole="button"
            accessibilityLabel={A.swap}
            style={[styles.swap, { backgroundColor: t.c.surface, borderColor: t.c.border }]}
            testID="add-swap"
          >
            <Icon name="swap" size={16} color="link" />
          </Pressable>
        </View>
        <View style={[styles.infoBox, { backgroundColor: t.c.subtle }]}>
          <Icon name="info" size={16} color="sub" />
          <AppText variant="caption" color="sub" style={styles.flex1}>
            {d.xferType === 'bill' ? A.billInfo : A.selfInfo}
          </AppText>
        </View>
        {noteInput}
      </>
    );
  } else {
    const plans: BorrowPlan[] = ['this_month', 'next_month', 'custom'];
    mid = (
      <>
        <Input
          label=""
          icon="users"
          value={d.lender}
          onChangeText={(lender) => set({ lender })}
          placeholder={A.lender}
          maxLength={40}
          testID="add-lender"
        />
        <AppText variant="caption" color="sub">
          {A.repayBy}
        </AppText>
        <View style={styles.wrapRow}>
          {plans.map((p) => (
            <Chip
              key={p}
              icon={p === 'custom' ? 'cal' : undefined}
              label={
                p === 'custom' && d.dueDay
                  ? `${A.plans.custom} · ${A.dueDay(d.dueDay)}`
                  : A.plans[p]
              }
              on={d.plan === p}
              onPress={() => {
                set({ plan: p });
                if (p === 'custom') setPicker('dueDay');
              }}
              testID={`add-plan-${p}`}
            />
          ))}
        </View>
        <View style={[styles.infoBox, { backgroundColor: t.c.warnSoft }]}>
          <Icon name="info" size={16} color="warn" />
          <AppText variant="caption" color="warn" style={styles.flex1}>
            {A.borrowInfo}
          </AppText>
        </View>
        {noteInput}
      </>
    );
  }

  /* ---------- pickers ---------- */
  const accountOptions = (list: readonly AccountRef[]): Option<number>[] =>
    list.map((a) => ({ value: a.id, label: accountLong(a), icon: accountIcon(a) }));
  const pickerProps: Record<
    Exclude<Picker, null | 'dueDay' | 'source'>,
    { title: string; options: Option<number>[]; value: number | null; onPick: (v: number) => void }
  > = {
    day: {
      title: A.pickDay,
      options: days.map((x) => ({ value: x.at, label: dayLabel(x.offset, x.at) })),
      value: d.occurredAt,
      onPick: (occurredAt) => set({ occurredAt }),
    },
    paid: {
      title: A.paidVia('').replace(/:\s*$/, ''),
      options: accountOptions(accounts),
      value: d.accountId,
      onPick: (accountId) => set({ accountId }),
    },
    into: {
      title: A.receivedInto,
      options: accountOptions(accounts.filter((a) => a.type !== 'card')),
      value: d.accountId,
      onPick: (accountId) => set({ accountId }),
    },
    from: {
      title: A.from,
      options: accountOptions(accounts.filter((a) => a.type !== 'card')),
      value: d.fromId,
      onPick: (fromId) => set({ fromId }),
    },
    to: {
      title: A.to,
      options: accountOptions(
        d.xferType === 'bill' ? cardsList : accounts.filter((a) => a.type !== 'card'),
      ),
      value: d.toId,
      onPick: (toId) => set({ toId }),
    },
    cat: {
      title: A.allCategories,
      options: expenseCats.map((c) => ({
        value: c.id,
        label: c.name,
        icon: isIconName(c.icon) ? c.icon : 'more',
      })),
      value: d.categoryId,
      onPick: (categoryId) => set({ categoryId }),
    },
  };

  const addSource = () => {
    const id = addExtraSource(db, newSource);
    if (id === null) {
      setSourceError(true);
      return;
    }
    setCatsVersion((v) => v + 1);
    set({ sourceId: id });
    setNewSource('');
    setSourceError(false);
    setPicker(null);
  };

  const amountColor: ColorToken = d.amount ? TONE[d.tab] : 'muted';
  return (
    <View style={styles.body} testID="add-body">
      <View style={styles.between}>
        <AppText variant="section">{A.title}</AppText>
        <Pressable
          onPress={hide}
          accessibilityRole="button"
          accessibilityLabel={A.close}
          style={styles.close}
        >
          <Icon name="x" size={22} color="sub" />
        </Pressable>
      </View>
      <Segmented<AddTab>
        testID="add-tabs"
        value={d.tab}
        onChange={(tab) => set({ tab })}
        items={(['exp', 'inc', 'xfer', 'bor'] as const).map((k) => ({
          value: k,
          label: A.tabs[k],
          icon: TAB_ICON[k],
        }))}
      />
      <View style={styles.amountWrap}>
        <View style={styles.amountRow}>
          <AppText color={amountColor} style={styles.amount} testID="add-amount">
            {`${d.amount && SIGN[d.tab] ? SIGN[d.tab] : ''}₹${formatAmountDraft(d.amount)}`}
          </AppText>
          <View style={[styles.cursor, { backgroundColor: t.c.brand }]} />
        </View>
        {error ? (
          <View style={styles.errRow} testID="add-error">
            <Icon name="alert" size={16} color="exp" />
            <AppText variant="caption" color="exp">
              {errorText(error)}
            </AppText>
          </View>
        ) : (
          <AppText variant="caption" color="muted">
            {A.hints[d.tab]}
          </AppText>
        )}
      </View>

      <ScrollView
        style={styles.flex1}
        contentContainerStyle={styles.mid}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {mid}
      </ScrollView>

      <View style={[styles.keys, { borderTopColor: t.c.border }]}>
        <AmountKeypad onKey={(k) => set({ amount: applyAmountKey(d.amount, k) })} />
        <Button
          label={saveLabel}
          onPress={save}
          loading={saving}
          style={{ marginTop: 10 }}
          testID="add-save"
        />
      </View>

      {picker && picker !== 'dueDay' && picker !== 'source' ? (
        <OptionSheet
          open
          title={pickerProps[picker].title}
          options={pickerProps[picker].options}
          value={pickerProps[picker].value ?? -1}
          onPick={pickerProps[picker].onPick}
          onClose={() => setPicker(null)}
          testID={`add-pick-${picker}`}
        />
      ) : null}
      <DayPickerSheet
        open={picker === 'dueDay'}
        title={A.repayBy}
        value={d.dueDay}
        onPick={(dueDay) => {
          set({ dueDay, plan: 'custom' });
          setPicker(null);
        }}
        onClose={() => setPicker(null)}
      />
      <Sheet open={picker === 'source'} onClose={() => setPicker(null)} title={A.newSource}>
        <Input
          label={A.source}
          value={newSource}
          onChangeText={(v) => {
            setNewSource(v);
            setSourceError(false);
          }}
          placeholder={A.newSourcePh}
          maxLength={30}
          error={sourceError ? A.sourceExists : undefined}
          autoFocus
          testID="add-src-input"
        />
        <Button
          label={A.addIt}
          onPress={addSource}
          disabled={!newSource.trim()}
          testID="add-src-save"
        />
      </Sheet>
    </View>
  );
}

function CatCell({
  icon,
  label,
  on,
  onPress,
  testID,
}: {
  icon: IconName;
  label: string;
  on: boolean;
  onPress: () => void;
  testID: string;
}) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      testID={testID}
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
      <Icon name={icon} size={20} color={on ? 'link' : 'sub'} />
      <AppText
        numberOfLines={1}
        color={on ? 'link' : 'sub'}
        weight="medium"
        style={styles.catLabel}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, gap: 10 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  close: {
    width: 44,
    height: 44,
    marginRight: -10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex1: { flex: 1 },
  amountWrap: { alignItems: 'center', paddingTop: 8, paddingBottom: 2, gap: 2 },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  amount: { fontSize: 40, lineHeight: 48, fontFamily: TYPE.hero.fontFamily, letterSpacing: -1.2 },
  cursor: { width: 2, height: 34 },
  errRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  mid: { gap: 10, paddingBottom: 8 },
  chipRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  wrapRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catCell: {
    width: '23%',
    flexGrow: 1,
    alignItems: 'center',
    gap: 5,
    paddingVertical: 9,
    paddingHorizontal: 2,
    borderRadius: 12,
  },
  catLabel: { fontSize: 11, lineHeight: 14 },
  noteField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 48,
    borderRadius: RADIUS.input,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  addSource: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 40,
    paddingHorizontal: 14,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  matchBox: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14 },
  xferCard: { borderRadius: 18, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 4 },
  acctRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  swap: {
    position: 'absolute',
    right: 46,
    top: '50%',
    marginTop: -16,
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  keys: { borderTopWidth: 1, paddingTop: 10, paddingBottom: 8 },
});
