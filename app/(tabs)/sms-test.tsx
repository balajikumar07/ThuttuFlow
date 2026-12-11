/**
 * Phase 9a: "Test the SMS reader". Paste a bank SMS (or pick a fake sample), see what the
 * reader understood, and save it through the same pipeline the real inbox reader uses.
 * New UI (no design frame). The SMS text lives only in this page's state; it is never saved.
 */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Button, Card, Chip, Icon, InfoBox, Input, Money } from '@/components';
import { SubHeader } from '@/components/SubHeader';
import { useToast } from '@/components/Toast';
import { copy } from '@/copy';
import { useDb } from '@/db/DbProvider';
import { listAccounts, listCategories } from '@/db/queries/ledger';
import { getSettings } from '@/db/queries/settings';
import { ingestSms, loadSmsContext } from '@/db/queries/sms';
import { formatLongDateTime, nowMs } from '@/domain/dates';
import { accountShort } from '@/domain/ledger';
import { classifySms, type Decision } from '@/sms/classify';
import { SAMPLES } from '@/sms/fixtures/samples';
import { useDataStore } from '@/state/dataStore';
import { FONT, SCREEN_PAD, useTheme } from '@/theme';

const S = copy.smsTest;
const PICKS = SAMPLES.filter((s) =>
  [
    'hdfc-upi-sent',
    'hdfc-card-bill',
    'hdfc-salary',
    'sbi-upi-debit',
    'icici-card-spent',
    'axis-upi-debit',
    'kotak-upi-received',
    'otp-hdfc-card',
    'promo-loan',
  ].includes(s.id),
);

export default function SmsTest() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { db } = useDb();
  const toast = useToast();
  const version = useDataStore((s) => s.version);
  const bump = useDataStore((s) => s.bump);
  const [sender, setSender] = useState('AD-HDFCBK');
  const [body, setBody] = useState('');
  const [read, setRead] = useState<{ decision: Decision; at: number } | null>(null);

  const names = useMemo(() => {
    void version;
    return {
      accounts: new Map(listAccounts(db).map((a) => [a.id, accountShort(a)])),
      categories: new Map(listCategories(db).map((c) => [c.id, c.name])),
      trackingOff: getSettings(db).activation_ts === null,
    };
  }, [db, version]);

  const ctx = () => loadSmsContext(db, { ignoreActivation: names.trackingOff });

  const doRead = () => {
    if (!body.trim()) return;
    const at = nowMs();
    setRead({ decision: classifySms({ sender, body, receivedAt: at }, ctx()), at });
  };

  const save = () => {
    if (!read) return;
    const r = ingestSms(db, { sender, body, receivedAt: read.at }, nowMs(), ctx());
    if (r.status === 'saved') toast.show(S.saved);
    else if (r.status === 'linked') toast.show(S.linked);
    else if (r.status === 'duplicate') toast.show(S.duplicate);
    else if (r.status === 'transfer_pair') toast.show(S.pair);
    else toast.show(S.reasons[r.reason]);
    bump();
  };

  const d = read?.decision ?? null;
  const plan = d?.action === 'save' ? d.plan : null;
  const kindLabel = plan
    ? plan.subtype
      ? S.kinds[plan.subtype]
      : plan.kind === 'transfer'
        ? S.kinds.self_transfer
        : S.kinds[plan.kind]
    : '';
  const account = (id: number | null, unknown: string | null) =>
    id !== null ? (names.accounts.get(id) ?? S.none) : unknown ? S.unknownAccount(unknown) : S.noAccount;

  const rows: [string, string][] = plan
    ? [
        [S.fields.type, kindLabel],
        [S.fields.account, account(plan.accountId, plan.unknownLast4)],
        ...(plan.toAccountId !== null ? [[S.fields.to, account(plan.toAccountId, null)] as [string, string]] : []),
        [S.fields.category, plan.categoryId !== null ? (names.categories.get(plan.categoryId) ?? S.none) : S.none],
        [S.fields.merchant, plan.merchant ?? S.none],
        [S.fields.mode, plan.mode ?? S.none],
        [S.fields.ref, plan.ref ?? S.none],
        [S.fields.when, formatLongDateTime(plan.occurredAt)],
        [S.fields.review, plan.needsReview ? S.yes : S.no],
      ]
    : [];

  return (
    <View style={[styles.root, { backgroundColor: t.c.canvas, paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" testID="sms-test">
        <SubHeader title={S.title} onBack={() => router.back()} />
        <InfoBox icon="shield">{S.info}</InfoBox>
        {names.trackingOff ? (
          <AppText variant="caption" weight="regular" color="warn" testID="sms-tracking-off">
            {S.trackingOff}
          </AppText>
        ) : null}
        <Input
          label={S.sender}
          icon="msg"
          value={sender}
          onChangeText={(v) => {
            setSender(v);
            setRead(null);
          }}
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder={S.senderPh}
          testID="sms-sender"
        />
        <View style={{ gap: 8 }}>
          <AppText variant="caption" color="sub">
            {S.message}
          </AppText>
          <TextInput
            value={body}
            onChangeText={(v) => {
              setBody(v);
              setRead(null);
            }}
            multiline
            placeholder={S.messagePh}
            placeholderTextColor={t.c.muted}
            autoCorrect={false}
            accessibilityLabel={S.message}
            style={[styles.area, { backgroundColor: t.c.subtle, borderColor: t.c.border, color: t.c.ink }]}
            testID="sms-body"
          />
        </View>
        <View style={{ gap: 8 }}>
          <AppText variant="caption" color="sub">
            {S.samples}
          </AppText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {PICKS.map((s) => (
              <Chip
                key={s.id}
                label={s.id}
                onPress={() => {
                  setSender(s.sender);
                  setBody(s.body);
                  setRead(null);
                }}
                testID={`sms-sample-${s.id}`}
              />
            ))}
          </ScrollView>
        </View>
        <View style={styles.row}>
          <Button
            label={S.clear}
            variant="secondary"
            onPress={() => {
              setBody('');
              setRead(null);
            }}
            style={styles.clear}
            testID="sms-clear"
          />
          <Button label={S.read} icon="search" onPress={doRead} disabled={!body.trim()} style={styles.flex1} testID="sms-read" />
        </View>

        {d ? (
          <Card style={styles.result} testID="sms-result">
            <View style={styles.row}>
              <Icon name={plan ? 'checkCircle' : 'ban'} size={20} color={plan ? 'inc' : 'exp'} />
              <AppText variant="section" style={styles.flex1}>
                {plan ? S.willSave : S.skipped}
              </AppText>
              {plan ? (
                <Money
                  paise={plan.amount}
                  kind={plan.kind === 'income' ? 'inc' : plan.kind === 'expense' ? 'exp' : 'xfer'}
                  sign={plan.kind === 'transfer' ? 'none' : 'auto'}
                  weight="bold"
                  testID="sms-amount"
                />
              ) : null}
            </View>
            {d.action === 'skip' ? (
              <AppText color="sub" testID="sms-reason">
                {S.reasons[d.reason]}
              </AppText>
            ) : (
              rows.map(([k, v], i) => (
                <View
                  key={k}
                  style={[styles.field, i > 0 && { borderTopWidth: 1, borderTopColor: t.c.border }]}
                >
                  <AppText variant="caption" color="sub" style={styles.key}>
                    {k}
                  </AppText>
                  <AppText weight="medium" style={styles.flex1} testID={`sms-field-${i}`}>
                    {v}
                  </AppText>
                </View>
              ))
            )}
            {plan ? <Button label={S.save} icon="check" onPress={save} testID="sms-save" /> : null}
          </Card>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: SCREEN_PAD, paddingBottom: 48, gap: 16 },
  area: {
    minHeight: 120,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    fontFamily: FONT.regular,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  chips: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  clear: { paddingHorizontal: 18 },
  flex1: { flex: 1, minWidth: 0 },
  result: { padding: 16, gap: 10 },
  field: { flexDirection: 'row', gap: 12, paddingTop: 10 },
  key: { width: 110 },
});
