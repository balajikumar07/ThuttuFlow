/**
 * 5B: add borrowed money (or money lent, mirrored wording, 5G).
 * Never income or spending. If borrowed money came into a bank and its credit SMS is already
 * in, it can be linked: that row becomes `borrowed_in`, so it isn't counted as income.
 */
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { copy } from '@/copy';
import { useDb } from '@/db/DbProvider';
import { findBorrowCredit, personHistory, saveBorrowing } from '@/db/queries/borrowed';
import { listAccounts } from '@/db/queries/ledger';
import { borrowDueDate, entryDays, type BorrowPlan } from '@/domain/addEntry';
import {
  initials,
  personSuggestions,
  validateBorrowForm,
  type BorrowFormError,
  type Direction,
  type Method,
} from '@/domain/borrowed';
import {
  formatDate,
  formatDayMonth,
  formatMonthYear,
  formatTimeIST,
  istParts,
  nowMs,
} from '@/domain/dates';
import { accountShort } from '@/domain/ledger';
import { formatINR, parseAmountInput } from '@/domain/money';
import { sanitizeLimit } from '@/domain/accountDraft';
import { useDataStore } from '@/state/dataStore';
import { useTheme } from '@/theme';

import { AppText } from '../AppText';
import { Button } from '../Button';
import { Chip } from '../Chip';
import { DayPickerSheet } from '../DayPickerSheet';
import { Icon } from '../Icon';
import { InfoBox } from '../InfoBox';
import { Input } from '../Input';
import { Money } from '../Money';
import { OptionSheet } from '../OptionSheet';
import { Segmented } from '../Segmented';
import { Sheet } from '../Sheet';
import { useToast } from '../Toast';
import { Toggle } from '../Toggle';

const S = copy.borrowed.sheet;
const AMOUNT_ERR = copy.amount.errors;

export function BorrowSheet({
  open,
  direction,
  onClose,
}: {
  open: boolean;
  direction: Direction;
  onClose: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} snapPoints={['92%']} testID="bw-add-sheet">
      {open ? <BorrowBody direction={direction} onClose={onClose} /> : null}
    </Sheet>
  );
}

export function BorrowBody({ direction, onClose }: { direction: Direction; onClose: () => void }) {
  const t = useTheme();
  const { db } = useDb();
  const toast = useToast();
  const bump = useDataStore((s) => s.bump);
  const [now] = useState(() => Date.now());
  const days = useMemo(() => entryDays(now), [now]);
  const history = useMemo(() => personHistory(db, direction), [db, direction]);
  const accounts = useMemo(() => listAccounts(db), [db]);

  const [person, setPerson] = useState('');
  const [focusName, setFocusName] = useState(false);
  const [amount, setAmount] = useState('');
  const [on, setOn] = useState(now);
  const [plan, setPlan] = useState<BorrowPlan>('this_month');
  const [dueDay, setDueDay] = useState<number | null>(null);
  const [via, setVia] = useState<Method>('cash');
  const [note, setNote] = useState('');
  const [linkCredit, setLinkCredit] = useState(true);
  const [picker, setPicker] = useState<'day' | 'due' | null>(null);
  const [error, setError] = useState<BorrowFormError | null>(null);

  const suggestions = focusName ? personSuggestions(history, person) : [];
  const parsed = parseAmountInput(amount);
  const credit =
    direction === 'borrowed' && via === 'bank' && parsed.ok
      ? findBorrowCredit(db, parsed.paise, on)
      : null;
  const creditAcc = credit ? (accounts.find((a) => a.id === credit.accountId) ?? null) : null;
  const due = plan === 'custom' && !dueDay ? null : borrowDueDate(plan, dueDay, now);

  const dayLabel = (offset: number, ts: number) => {
    if (offset === 0) return `${copy.add.today}, ${formatDate(ts)}`;
    if (offset === 1) return `${copy.add.yesterday}, ${formatDate(ts)}`;
    return formatDate(ts);
  };
  const dayOffset = days.find((d) => d.at === on)?.offset ?? 0;

  const save = () => {
    const r = validateBorrowForm(
      { direction, person, amount, borrowedOn: on, plan, dueDay, receivedVia: via, note },
      now,
    );
    if (!r.ok) {
      setError(r.error);
      return;
    }
    try {
      saveBorrowing(db, r.value, credit && linkCredit ? credit.id : null, nowMs());
    } catch {
      toast.show(copy.add.failed);
      return;
    }
    bump();
    toast.show(S.saved(formatINR(r.value.amount), r.value.person));
    onClose();
  };

  const amountError =
    error && error !== 'person' && error !== 'dueDay' ? AMOUNT_ERR[error] : undefined;
  const plans: BorrowPlan[] = ['this_month', 'next_month', 'custom'];

  return (
    <View style={styles.body} testID="bw-form">
      <View style={styles.between}>
        <AppText variant="section">{S.title[direction]}</AppText>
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
        <Input
          label={S.person[direction]}
          icon="users"
          value={person}
          onChangeText={(v) => {
            setPerson(v);
            if (error === 'person') setError(null);
          }}
          onFocus={() => setFocusName(true)}
          onBlur={() => setFocusName(false)}
          placeholder={S.personPh[direction]}
          maxLength={40}
          error={error === 'person' ? S.errors.person[direction] : undefined}
          testID="bw-person"
        />
        {suggestions.length > 0 ? (
          <View style={[styles.suggest, { backgroundColor: t.c.surface, borderColor: t.c.border }]}>
            {suggestions.map((h, i) => (
              <Pressable
                key={h.person}
                onPress={() => {
                  setPerson(h.person);
                  setFocusName(false);
                }}
                accessibilityRole="button"
                style={[
                  styles.suggestRow,
                  i > 0 && { borderTopWidth: 1, borderTopColor: t.c.border },
                ]}
                testID={`bw-suggest-${i}`}
              >
                <View style={[styles.avatarSm, { backgroundColor: t.c.subtle }]}>
                  <AppText variant="caption" weight="semibold">
                    {initials(h.person)}
                  </AppText>
                </View>
                <View style={styles.flex1}>
                  <AppText weight="semibold">{h.person}</AppText>
                  <AppText variant="caption" weight="regular" color="muted">
                    {h.allSettled
                      ? S.settledSince(formatMonthYear(h.lastOn))
                      : S.entries(h.entries, shortDate(h.lastOn))}
                  </AppText>
                </View>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>

      <Input
        label={S.amount}
        prefix="₹"
        value={amount}
        onChangeText={(v) => {
          setAmount(sanitizeLimit(v));
          if (amountError) setError(null);
        }}
        keyboardType="decimal-pad"
        placeholder="0"
        error={amountError}
        testID="bw-amount"
      />

      <View style={{ gap: 8 }}>
        <AppText variant="caption" color="sub">
          {S.on[direction]}
        </AppText>
        <Chip
          icon="cal"
          label={dayLabel(dayOffset, on)}
          caret
          onPress={() => setPicker('day')}
          testID="bw-day"
        />
      </View>

      <View style={{ gap: 8 }}>
        <AppText variant="caption" color="sub">
          {S.plan}
        </AppText>
        <View style={styles.chips}>
          {plans.map((p) => (
            <Chip
              key={p}
              icon={p === 'custom' ? 'cal' : undefined}
              label={
                p === 'custom' && dueDay
                  ? `${S.plans.custom} · ${copy.add.dueDay(dueDay)}`
                  : S.plans[p]
              }
              on={plan === p}
              onPress={() => {
                setPlan(p);
                if (error === 'dueDay') setError(null);
                if (p === 'custom') setPicker('due');
              }}
              testID={`bw-plan-${p}`}
            />
          ))}
        </View>
        {due !== null ? (
          <AppText variant="caption" weight="regular" color="muted" testID="bw-due-hint">
            {S.dueHint[plan](formatDate(due))}
          </AppText>
        ) : null}
        {error === 'dueDay' ? (
          <AppText variant="caption" color="exp">
            {S.errors.dueDay}
          </AppText>
        ) : null}
      </View>

      <View style={{ gap: 8 }}>
        <AppText variant="caption" color="sub">
          {S.via[direction]}
        </AppText>
        <Segmented
          items={[
            { value: 'cash', label: copy.borrowed.mode.cash },
            { value: 'bank', label: copy.borrowed.mode.bank },
          ]}
          value={via}
          onChange={setVia}
          testID="bw-via"
        />
      </View>

      {direction === 'borrowed' && via === 'bank' && parsed.ok ? (
        <View style={{ gap: 8 }}>
          <AppText variant="caption" color="sub">
            {S.credit}
          </AppText>
          {credit ? (
            <View style={[styles.match, { borderColor: t.c.brand }]} testID="bw-credit">
              <View style={styles.flex1}>
                <AppText weight="semibold">{credit.merchant ?? S.creditLink}</AppText>
                <AppText variant="caption" weight="regular" color="muted">
                  {S.creditFound(
                    `${shortDate(credit.occurredAt)}, ${formatTimeIST(credit.occurredAt)}`,
                    accountShort(creditAcc),
                  )}
                </AppText>
                {credit.merchant ? (
                  <AppText variant="caption" weight="regular" color="sub">
                    {S.creditLink}
                  </AppText>
                ) : null}
              </View>
              <Money paise={parsed.paise} sign="none" weight="semibold" />
              <Toggle
                value={linkCredit}
                onChange={setLinkCredit}
                accessibilityLabel={S.creditLink}
                testID="bw-credit-toggle"
              />
            </View>
          ) : (
            <View style={[styles.noMatch, { borderColor: t.c.strong }]}>
              <Icon name="hour" size={16} color="muted" />
              <AppText variant="caption" weight="regular" color="muted" style={styles.flex1}>
                {S.creditNone}
              </AppText>
            </View>
          )}
        </View>
      ) : null}

      <Input
        label={S.notes}
        value={note}
        onChangeText={setNote}
        placeholder={S.notesPh}
        multiline
        maxLength={140}
        testID="bw-note"
      />

      <InfoBox icon="info" bg="warnSoft" fg="warn">
        <AppText variant="caption" color="warn">
          {direction === 'borrowed' ? S.info : S.lentInfo}
        </AppText>
      </InfoBox>

      <Button label={S.save[direction]} onPress={save} testID="bw-save" />

      <OptionSheet
        open={picker === 'day'}
        title={S.on[direction]}
        value={on}
        options={days.map((d) => ({ value: d.at, label: dayLabel(d.offset, d.at) }))}
        onPick={setOn}
        onClose={() => setPicker(null)}
      />
      <DayPickerSheet
        open={picker === 'due'}
        title={S.pickDay}
        body={S.pickDayBody}
        value={dueDay}
        onPick={(d) => {
          setDueDay(d);
          setPicker(null);
        }}
        onClose={() => setPicker(null)}
      />
    </View>
  );
}

function shortDate(ts: number): string {
  const p = istParts(ts);
  return formatDayMonth(p.y, p.m, p.d);
}

const styles = StyleSheet.create({
  body: { gap: 18 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  close: {
    width: 44,
    height: 44,
    marginRight: -10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex1: { flex: 1 },
  chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  suggest: { borderRadius: 16, borderWidth: 1, paddingVertical: 4 },
  suggestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  avatarSm: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  match: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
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
