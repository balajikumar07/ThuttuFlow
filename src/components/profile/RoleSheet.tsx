/**
 * 7B: add a new role (promotion or new company). Saving closes the current role at the month
 * before the new start and inserts the new one, in one transaction. Past roles never change.
 */
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { copy } from '@/copy';
import { useDb } from '@/db/DbProvider';
import { addRole } from '@/db/queries/profile';
import {
  pctChange,
  startMonthOptions,
  validateRole,
  type Role,
  type RoleError,
  type RoleKind,
} from '@/domain/career';
import { monthKeyOf, monthLabel, nowMs, type MonthKey } from '@/domain/dates';
import { parseAmountInput } from '@/domain/money';
import { sanitizeLimit } from '@/domain/accountDraft';
import { useDataStore } from '@/state/dataStore';

import { Badge } from '../Badge';
import { Button } from '../Button';
import { Chip } from '../Chip';
import { InfoBox } from '../InfoBox';
import { Input } from '../Input';
import { OptionSheet } from '../OptionSheet';
import { Segmented } from '../Segmented';
import { Sheet } from '../Sheet';
import { useToast } from '../Toast';
import { AppText } from '../AppText';
import { SheetTitle } from './parts';

const R = copy.profile.role;

export function RoleSheet({
  open,
  current,
  onClose,
}: {
  open: boolean;
  current: Role | null;
  onClose: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} snapPoints={['92%']} testID="role-sheet">
      {open ? <RoleBody current={current} onClose={onClose} /> : null}
    </Sheet>
  );
}

export function RoleBody({ current, onClose }: { current: Role | null; onClose: () => void }) {
  const { db } = useDb();
  const toast = useToast();
  const bump = useDataStore((s) => s.bump);
  const [now] = useState(() => Date.now());
  const nowMonth = monthKeyOf(now);
  const months = useMemo(() => startMonthOptions(nowMonth), [nowMonth]);

  const [kind, setKind] = useState<RoleKind>('promo');
  const [company, setCompany] = useState(current?.company ?? '');
  const [title, setTitle] = useState('');
  const [salary, setSalary] = useState('');
  const [start, setStart] = useState<MonthKey | null>(current ? nowMonth : null);
  const [note, setNote] = useState('');
  const [picker, setPicker] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<string, RoleError>>>({});

  const parsed = parseAmountInput(salary);
  const pct = current && parsed.ok ? pctChange(current.monthlySalary, parsed.paise) : null;

  const switchKind = (k: RoleKind) => {
    setKind(k);
    // Promotion keeps the company; a new company starts empty.
    if (k === 'promo') setCompany(current?.company ?? company);
    else if (company === current?.company) setCompany('');
  };

  const save = () => {
    const r = validateRole(
      { kind, company, title, salary, startMonth: start, note },
      current,
      nowMonth,
    );
    if (!r.ok) {
      setErrors(r.errors);
      return;
    }
    try {
      addRole(db, r.value, nowMs());
    } catch {
      toast.show(copy.add.failed);
      return;
    }
    bump();
    toast.show(R.saved);
    onClose();
  };

  const amountErr = errors.salary
    ? copy.amount.errors[errors.salary as keyof typeof copy.amount.errors]
    : undefined;
  const startErr = errors.start ? R.errors[errors.start as keyof typeof R.errors] : undefined;

  return (
    <View style={styles.body} testID="role-form">
      <SheetTitle title={current ? R.title : R.firstTitle} sub={R.sub} onClose={onClose} />
      {current ? (
        <Segmented
          items={[
            { value: 'promo', label: R.kinds.promo, icon: 'trendUp' },
            { value: 'move', label: R.kinds.move, icon: 'building' },
          ]}
          value={kind}
          onChange={switchKind}
          testID="role-kind"
        />
      ) : null}
      <Input
        label={R.company}
        icon="building"
        value={company}
        onChangeText={(v) => {
          setCompany(v);
          setErrors((e) => ({ ...e, company: undefined }));
        }}
        placeholder={R.companyPh}
        maxLength={40}
        error={errors.company ? R.errors.company : undefined}
        testID="role-company"
      />
      <Input
        label={R.title_}
        icon="briefcase"
        value={title}
        onChangeText={(v) => {
          setTitle(v);
          setErrors((e) => ({ ...e, title: undefined }));
        }}
        placeholder={R.titlePh}
        maxLength={40}
        error={errors.title ? R.errors.title : undefined}
        testID="role-title"
      />
      <View style={{ gap: 8 }}>
        <Input
          label={current ? R.salary : R.firstSalary}
          prefix="₹"
          value={salary}
          onChangeText={(v) => {
            setSalary(sanitizeLimit(v));
            setErrors((e) => ({ ...e, salary: undefined }));
          }}
          keyboardType="decimal-pad"
          placeholder="0"
          error={amountErr}
          testID="role-salary"
        />
        {pct !== null ? (
          <View style={styles.badgeRow}>
            <Badge
              label={R.vsNow(`${pct >= 0 ? '+' : '−'}${Math.abs(pct)}%`)}
              tone={pct >= 0 ? 'inc' : 'exp'}
            />
          </View>
        ) : null}
      </View>
      <View style={{ gap: 8 }}>
        <AppText variant="caption" color="sub">
          {R.start}
        </AppText>
        <Chip
          icon="cal"
          label={start ? monthLabel(start) : R.pickStart}
          caret
          onPress={() => setPicker(true)}
          testID="role-start"
        />
        {startErr ? (
          <AppText variant="caption" color="exp">
            {startErr}
          </AppText>
        ) : null}
      </View>
      <Input
        label={R.notes}
        value={note}
        onChangeText={setNote}
        placeholder={R.notesPh}
        multiline
        maxLength={140}
        testID="role-note"
      />
      {current ? (
        <InfoBox icon="archive">{R.closes(current.company, current.title)}</InfoBox>
      ) : null}
      <Button
        label={current ? R.save : R.saveFirst}
        icon="check"
        onPress={save}
        testID="role-save"
      />
      <OptionSheet
        open={picker}
        title={R.pickStart}
        value={start ?? ''}
        options={months.map((m) => ({ value: m, label: monthLabel(m) }))}
        onPick={(m) => {
          setStart(m);
          setErrors((e) => ({ ...e, start: undefined }));
        }}
        onClose={() => setPicker(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 18 },
  badgeRow: { flexDirection: 'row' },
});
