import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  CardArt,
  DayPickerSheet,
  Icon,
  Input,
  Segmented,
} from '@/components';
import { ObScreen } from '@/components/onboarding/ObScreen';
import { copy } from '@/copy';
import { useDb } from '@/db/DbProvider';
import { saveOnboardingAccounts } from '@/db/queries/onboarding';
import { getSettings, setSetting } from '@/db/queries/settings';
import {
  LAST4_KEYBOARD,
  NICKNAME_MAX,
  newDraft,
  nextDraftKey,
  ordinal,
  parseDrafts,
  sanitizeLast4,
  sanitizeLimit,
  validateDrafts,
  type AccountDraft,
  type DraftErrors,
  type DraftType,
} from '@/domain/accountDraft';
import { backFromStep, goToStep, useOnboardingStep } from '@/navigation/onboardingNav';

const A = copy.onboarding.accounts;

/** 1C · Add banks and cards. Zero accounts is fine: Cash in hand always exists. */
export default function Accounts() {
  useOnboardingStep(3);
  const { db } = useDb();
  const [drafts, setDrafts] = useState<AccountDraft[]>(() => {
    const saved = parseDrafts(getSettings(db).onboarding_draft);
    return saved.length ? saved : [newDraft('d0')];
  });
  const [errors, setErrors] = useState<Record<string, DraftErrors>>({});
  const [picker, setPicker] = useState<string | null>(null);

  const commit = (next: AccountDraft[]) => {
    setDrafts(next);
    // Only nicknames, last 4 digits, limits and days: never a full number (sanitized on input).
    setSetting(db, 'onboarding_draft', JSON.stringify(next));
  };
  const update = (key: string, patch: Partial<AccountDraft>) => {
    commit(drafts.map((d) => (d.key === key ? { ...d, ...patch } : d)));
    if (errors[key]) {
      const { [key]: _gone, ...rest } = errors;
      setErrors(rest);
    }
  };
  const remove = (key: string) => {
    const left = drafts.filter((d) => d.key !== key);
    commit(left.length ? left : [newDraft(nextDraftKey(drafts))]);
  };

  const onContinue = () => {
    const r = validateDrafts(drafts);
    if (!r.ok) {
      setErrors(r.errors);
      return;
    }
    saveOnboardingAccounts(db, r.accounts);
    goToStep(4);
  };

  const picking = drafts.find((d) => d.key === picker) ?? null;
  const hasErrors = Object.keys(errors).length > 0;

  return (
    <ObScreen
      testID="ob-1c"
      step={3}
      onBack={() => backFromStep(3)}
      title={A.title}
      body={A.body}
      footer={
        <>
          {hasErrors ? (
            <AppText variant="caption" color="exp" align="center" testID="ob-1c-errors">
              {A.fixErrors}
            </AppText>
          ) : null}
          <Button testID="ob-next" label={copy.onboarding.continue} onPress={onContinue} />
        </>
      }
    >
      {drafts.map((d, i) => (
        <AccountForm
          key={d.key}
          n={i + 1}
          draft={d}
          errors={errors[d.key]}
          onChange={(p) => update(d.key, p)}
          onRemove={() => remove(d.key)}
          onPickDay={() => setPicker(d.key)}
        />
      ))}
      <Button
        testID="add-another"
        label={A.addAnother}
        variant="dashed"
        icon="plus"
        onPress={() => commit([...drafts, newDraft(nextDraftKey(drafts))])}
      />
      <DayPickerSheet
        open={!!picking}
        title={A.billingTitle}
        body={A.billingBody}
        value={picking?.billingDay ?? null}
        onClose={() => setPicker(null)}
        onPick={(day) => {
          if (picking) update(picking.key, { billingDay: day });
          setPicker(null);
        }}
      />
    </ObScreen>
  );
}

function AccountForm({
  n,
  draft: d,
  errors,
  onChange,
  onRemove,
  onPickDay,
}: {
  n: number;
  draft: AccountDraft;
  errors?: DraftErrors;
  onChange: (p: Partial<AccountDraft>) => void;
  onRemove: () => void;
  onPickDay: () => void;
}) {
  const card = d.type === 'card';
  const err = (f: keyof DraftErrors) => {
    const code = errors?.[f];
    return code ? A.errors[code] : undefined;
  };
  return (
    <Card style={styles.card} testID={`acct-${n}`}>
      <View style={styles.head}>
        <AppText variant="caption" color="muted">
          {A.account(n)}
        </AppText>
        <Pressable
          testID={`acct-${n}-remove`}
          onPress={onRemove}
          accessibilityRole="button"
          accessibilityLabel={`${A.remove} ${n}`}
          hitSlop={12}
        >
          <Icon name="trash" size={20} color="muted" />
        </Pressable>
      </View>
      <Segmented<DraftType>
        testID={`acct-${n}-type`}
        items={[
          { value: 'bank', label: A.bank },
          { value: 'card', label: A.card },
        ]}
        value={d.type}
        onChange={(type) => onChange({ type })}
      />
      {card ? <CardArt nickname={d.nickname} last4={d.last4} /> : null}
      <Input
        testID={`acct-${n}-nickname`}
        label={A.nickname}
        icon={card ? 'card' : 'bank'}
        placeholder={card ? A.nicknameCardPh : A.nicknameBankPh}
        value={d.nickname}
        maxLength={NICKNAME_MAX}
        onChangeText={(nickname) => onChange({ nickname })}
        error={err('nickname')}
      />
      <Input
        testID={`acct-${n}-last4`}
        label={A.last4}
        prefix="•••• "
        counter={`${d.last4.length}/4`}
        keyboardType={LAST4_KEYBOARD}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={4}
        value={d.last4}
        onChangeText={(v) => onChange({ last4: sanitizeLast4(v) })}
        help={copy.input.lastFourHelp}
        error={err('last4')}
      />
      {card ? (
        <View style={styles.pair}>
          <View style={styles.grow}>
            <Input
              testID={`acct-${n}-limit`}
              label={A.limit}
              prefix="₹"
              keyboardType="decimal-pad"
              value={d.limit}
              onChangeText={(v) => onChange({ limit: sanitizeLimit(v) })}
              error={err('limit')}
            />
          </View>
          <Pressable
            style={styles.grow}
            onPress={onPickDay}
            testID={`acct-${n}-billing`}
            accessibilityRole="button"
            accessibilityLabel={`${A.billing}: ${d.billingDay ? ordinal(d.billingDay) : A.billingPh}`}
          >
            <View pointerEvents="none">
              <Input
                label={A.billing}
                icon="cal"
                editable={false}
                placeholder={A.billingPh}
                value={d.billingDay ? ordinal(d.billingDay) : ''}
                error={err('billingDay')}
              />
            </View>
          </Pressable>
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 16 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pair: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  grow: { flex: 1 },
});
