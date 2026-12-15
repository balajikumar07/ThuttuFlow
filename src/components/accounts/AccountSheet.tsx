/**
 * 6B: add or edit a bank account / credit card. Only the last 4 digits are kept.
 * Editing shows "Archive account"; the account's history stays.
 */
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { copy } from '@/copy';
import { useDb } from '@/db/DbProvider';
import { archiveAccount, saveAccount } from '@/db/queries/accounts';
import { LAST4_KEYBOARD, ordinal, sanitizeLast4, sanitizeLimit, NICKNAME_MAX } from '@/domain/accountDraft';
import {
  BANK_NAME_MAX,
  sanitizeKeyword,
  validateAccountForm,
  type AccountForm,
  type AccountFormErrors,
} from '@/domain/accounts';
import { nowMs } from '@/domain/dates';
import { useDataStore } from '@/state/dataStore';
import { useTheme } from '@/theme';

import { AppText } from '../AppText';
import { Badge } from '../Badge';
import { Button } from '../Button';
import { CardArt, type CardArtKind } from '../CardArt';
import { DayPickerSheet } from '../DayPickerSheet';
import { Icon } from '../Icon';
import { Input } from '../Input';
import { Segmented } from '../Segmented';
import { Sheet } from '../Sheet';
import { Tile } from '../Tile';
import { useToast } from '../Toast';
import { Toggle } from '../Toggle';

const S = copy.accounts.sheet;

export interface EditableAccount {
  id: number;
  type: 'bank' | 'card' | 'cash';
  nickname: string;
  bankName: string | null;
  last4: string | null;
  smsKeyword: string | null;
  smsTracking: boolean;
  creditLimit: number | null;
  statementDay: number | null;
  dueDay: number | null;
}

export interface AccountSheetProps {
  open: boolean;
  /** null = add a new one. */
  account: EditableAccount | null;
  defaultType: 'bank' | 'card';
  /** Art used for a new card preview. */
  art?: CardArtKind;
  onClose: () => void;
}

export function AccountSheet({ open, account, defaultType, art, onClose }: AccountSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} snapPoints={['92%']} testID="account-sheet">
      {open ? (
        <AccountBody
          key={account?.id ?? `new-${defaultType}`}
          account={account}
          defaultType={defaultType}
          art={art}
          onClose={onClose}
        />
      ) : null}
    </Sheet>
  );
}

function toForm(a: EditableAccount | null, type: 'bank' | 'card'): AccountForm {
  if (!a) {
    return {
      type,
      nickname: '',
      bankName: '',
      last4: '',
      smsKeyword: '',
      smsTracking: true,
      limit: '',
      statementDay: null,
      dueDay: null,
    };
  }
  return {
    type: a.type === 'card' ? 'card' : 'bank',
    nickname: a.nickname,
    bankName: a.bankName ?? '',
    last4: a.last4 ?? '',
    smsKeyword: a.smsKeyword ?? '',
    smsTracking: a.smsTracking,
    limit: a.creditLimit ? String(a.creditLimit / 100) : '',
    statementDay: a.statementDay,
    dueDay: a.dueDay,
  };
}

export function AccountBody({
  account,
  defaultType,
  art = 'pattern',
  onClose,
}: Omit<AccountSheetProps, 'open'>) {
  const t = useTheme();
  const { db } = useDb();
  const toast = useToast();
  const bump = useDataStore((s) => s.bump);
  const [f, setF] = useState<AccountForm>(() => toForm(account, defaultType));
  const [errors, setErrors] = useState<AccountFormErrors>({});
  const [day, setDay] = useState<'statementDay' | 'dueDay' | null>(null);
  const card = f.type === 'card';
  const editing = account !== null;

  const set = (p: Partial<AccountForm>) => {
    setF((x) => ({ ...x, ...p }));
    setErrors({});
  };

  const save = () => {
    const r = validateAccountForm(f);
    if (!r.ok) {
      setErrors(r.errors);
      return;
    }
    saveAccount(db, r.value, account?.id ?? null, nowMs());
    bump();
    toast.show(S.saved(r.value.nickname));
    onClose();
  };

  const archive = () => {
    if (!account) return;
    Alert.alert(S.archiveTitle, S.archiveBody, [
      { text: S.cancel, style: 'cancel' },
      {
        text: S.archiveYes,
        style: 'destructive',
        onPress: () => {
          archiveAccount(db, account.id, nowMs());
          bump();
          toast.show(S.archived(account.nickname));
          onClose();
        },
      },
    ]);
  };

  const dayField = (which: 'statementDay' | 'dueDay', label: string, icon: 'cal' | 'hour') => (
    <View style={styles.flex1}>
      <AppText variant="caption" color="sub" style={{ marginBottom: 8 }}>
        {label}
      </AppText>
      <Pressable
        testID={`acct-${which}`}
        onPress={() => setDay(which)}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={[
          styles.dayField,
          {
            backgroundColor: t.c.subtle,
            borderColor: errors[which] ? t.c.exp : t.c.border,
            borderWidth: errors[which] ? 1.5 : 1,
          },
        ]}
      >
        <Icon name={icon} size={20} color="muted" />
        <AppText style={styles.flex1} color={f[which] ? 'ink' : 'muted'}>
          {f[which] ? String(f[which]) : S.pick}
        </AppText>
        <AppText variant="caption" color="muted">
          {S.dayRange}
        </AppText>
      </Pressable>
      {errors[which] ? (
        <AppText variant="caption" color="exp" style={{ marginTop: 4 }}>
          {S.dayError}
        </AppText>
      ) : null}
    </View>
  );

  return (
    <View style={styles.body} testID="account-form">
      <View style={styles.between}>
        <AppText variant="section">{editing ? S.editTitle : S.addTitle}</AppText>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={S.cancel}
          style={styles.close}
        >
          <Icon name="x" size={22} color="sub" />
        </Pressable>
      </View>

      {!editing ? (
        <Segmented<'bank' | 'card'>
          testID="acct-type"
          value={f.type}
          onChange={(type) => set({ type })}
          items={[
            { value: 'bank', label: S.bank, icon: 'bank' },
            { value: 'card', label: S.card, icon: 'card' },
          ]}
        />
      ) : null}

      {card ? (
        <CardArt nickname={f.nickname || S.card} last4={f.last4} art={art} brand={f.bankName} />
      ) : (
        <View style={[styles.bankPreview, { backgroundColor: t.c.subtle }]}>
          <Tile icon="bank" size={44} iconSize={22} bg="brandSoft" fg="link" radius={12} />
          <View style={styles.flex1}>
            <AppText variant="bodyStrong" weight="semibold" numberOfLines={1}>
              {f.nickname || S.bank}
            </AppText>
            <AppText variant="caption" weight="regular" color="sub">
              {`${f.bankName ? `${f.bankName} ` : ''}•••• ${f.last4.padEnd(4, '_')}`}
            </AppText>
          </View>
          <Badge label={S.preview} />
        </View>
      )}

      <Input
        label={S.nickname}
        icon={card ? 'card' : 'bank'}
        value={f.nickname}
        onChangeText={(nickname) => set({ nickname })}
        maxLength={NICKNAME_MAX}
        error={errors.nickname ? S.nicknameError : undefined}
        testID="acct-nickname"
      />
      <Input
        label={S.bankName}
        value={f.bankName}
        onChangeText={(bankName) => set({ bankName })}
        placeholder={S.bankNamePh}
        maxLength={BANK_NAME_MAX}
        testID="acct-bank"
      />
      <View style={{ gap: 6 }}>
        <Input
          label={S.last4}
          prefix="••••"
          value={f.last4}
          onChangeText={(v) => set({ last4: sanitizeLast4(v) })}
          keyboardType={LAST4_KEYBOARD}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={4}
          counter={`${f.last4.length}/4`}
          autoComplete="off"
          importantForAutofill="no"
          testID="acct-last4"
        />
        <View style={styles.row}>
          <Icon name="shieldAlert" size={16} color={errors.last4 ? 'exp' : 'warn'} />
          <AppText variant="caption" color={errors.last4 ? 'exp' : 'warn'}>
            {errors.last4 ? S.last4Error : S.last4Help}
          </AppText>
        </View>
      </View>
      <Input
        label={S.keyword}
        icon="msg"
        value={f.smsKeyword}
        onChangeText={(v) => set({ smsKeyword: sanitizeKeyword(v) })}
        autoCapitalize="characters"
        autoCorrect={false}
        help={S.keywordHelp(f.smsKeyword)}
        testID="acct-keyword"
      />
      <View style={[styles.smsRow, { borderColor: t.c.border }]}>
        <Tile
          icon="msg"
          size={36}
          iconSize={18}
          bg={f.smsTracking ? 'incSoft' : 'subtle'}
          fg={f.smsTracking ? 'inc' : 'sub'}
          radius={10}
        />
        <View style={styles.flex1}>
          <AppText weight="semibold">{S.sms}</AppText>
          <AppText variant="caption" weight="regular" color="sub">
            {f.smsTracking ? S.smsOn : S.smsOff}
          </AppText>
        </View>
        <Toggle
          value={f.smsTracking}
          onChange={(smsTracking) => set({ smsTracking })}
          accessibilityLabel={S.sms}
          testID="acct-sms"
        />
      </View>

      {card ? (
        <>
          <Input
            label={S.limit}
            prefix="₹"
            value={f.limit}
            onChangeText={(v) => set({ limit: sanitizeLimit(v) })}
            keyboardType="decimal-pad"
            error={errors.limit ? S.limitError : undefined}
            testID="acct-limit"
          />
          <View style={styles.pair}>
            {dayField('statementDay', S.statement, 'cal')}
            {dayField('dueDay', S.dueDay, 'hour')}
          </View>
          {f.statementDay && f.dueDay ? (
            <AppText variant="caption" weight="regular" color="muted">
              {S.cycleHelp(ordinal(f.statementDay), ordinal(f.dueDay))}
            </AppText>
          ) : null}
        </>
      ) : null}

      <Button label={S.save(card)} icon="check" onPress={save} testID="acct-save" />
      {editing ? (
        <Button
          label={S.archive}
          icon="trash"
          variant="ghost"
          onPress={archive}
          testID="acct-archive"
        />
      ) : null}

      <DayPickerSheet
        open={day !== null}
        title={day === 'dueDay' ? S.duePick : S.statementPick}
        value={day ? f[day] : null}
        onPick={(d) => {
          if (day) set({ [day]: d });
          setDay(null);
        }}
        onClose={() => setDay(null)}
      />
    </View>
  );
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
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  bankPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 16,
  },
  smsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  pair: { flexDirection: 'row', gap: 12 },
  dayField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 48,
    borderRadius: 12,
    paddingHorizontal: 14,
  },
});
