import { useEffect, useReducer } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { copy } from '@/copy';
import { PIN_SETUP_START, pinSetupReducer, type PinSetupKey } from '@/domain/pin';
import { RADIUS, useTheme } from '@/theme';

import { AppText } from './AppText';
import { Icon } from './Icon';
import { Keypad, PinDots, type PinKey } from './Keypad';
import { Sheet } from './Sheet';
import { StepPills } from './StepPills';

const P = copy.onboarding.pinSheet;

export interface PinSetupSheetProps {
  open: boolean;
  onClose: () => void;
  /** Called once with the confirmed PIN. The sheet shows "Saving…" until `saving` is false. */
  onDone: (pin: string) => void;
  saving?: boolean;
}

/**
 * "Create your 4-digit PIN" (frames 1B · Set your PIN / PIN mismatch / Weak PIN).
 * Same sheet is reused by 0F (new PIN after Forgot) and 7F (change PIN).
 */
export function PinSetupSheet({ open, onClose, onDone, saving }: PinSetupSheetProps) {
  return (
    <Sheet open={open} onClose={onClose}>
      {open ? <PinSetupBody onClose={onClose} onDone={onDone} saving={saving} /> : null}
    </Sheet>
  );
}

/** The sheet's content. Exported for tests; state resets each time the sheet opens. */
export function PinSetupBody({ onClose, onDone, saving }: Omit<PinSetupSheetProps, 'open'>) {
  const t = useTheme();
  const [s, press] = useReducer(pinSetupReducer, PIN_SETUP_START);

  useEffect(() => {
    if (s.done) onDone(s.done);
  }, [s.done, onDone]);

  const confirming = s.stage === 'confirm' || s.error?.kind === 'mismatch';
  const err = s.error;
  const onKey = (k: PinKey) => {
    if (k !== 'bio') press(k as PinSetupKey);
  };

  if (saving || s.done) {
    return (
      <View style={styles.saving} testID="pin-saving">
        <ActivityIndicator color={t.c.brand} />
        <AppText color="sub">{P.saving}</AppText>
      </View>
    );
  }

  return (
    <View style={styles.body} testID="pin-setup">
      <View style={styles.head}>
        <View style={styles.headText}>
          <AppText variant="section">{confirming ? P.confirmTitle : P.createTitle}</AppText>
          <AppText variant="caption" color="sub">
            {confirming ? P.confirmBody : P.createBody}
          </AppText>
        </View>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={P.close}
          style={styles.close}
          testID="pin-close"
        >
          <Icon name="x" size={22} color="sub" />
        </Pressable>
      </View>

      <StepPills labels={P.steps} current={s.stage === 'confirm' ? 1 : 0} />

      <View style={styles.dots}>
        <PinDots filled={err ? 4 : s.digits.length} error={!!err} shakeKey={s.shake} />
      </View>

      {err ? (
        <View
          testID={`pin-error-${err.kind}`}
          accessibilityLiveRegion="polite"
          style={[
            styles.msg,
            { backgroundColor: err.kind === 'mismatch' ? t.c.expSoft : t.c.warnSoft },
          ]}
        >
          <Icon
            name={err.kind === 'mismatch' ? 'alert' : 'shieldAlert'}
            size={16}
            color={err.kind === 'mismatch' ? 'exp' : 'warn'}
          />
          <AppText variant="caption" color={err.kind === 'mismatch' ? 'exp' : 'warn'}>
            {err.kind === 'mismatch' ? P.mismatch : P.weak(err.pin)}
          </AppText>
        </View>
      ) : (
        <View style={styles.rules}>
          {[P.ruleEasy, P.ruleRepeat].map((r) => (
            <View key={r} style={styles.rule}>
              <Icon name="check" size={14} color="inc" />
              <AppText variant="caption" color="inc">
                {r}
              </AppText>
            </View>
          ))}
        </View>
      )}

      <Keypad onKey={onKey} />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 16, paddingTop: 4, paddingHorizontal: 4 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  headText: { gap: 2, flex: 1 },
  close: {
    width: 44,
    height: 44,
    marginTop: -8,
    marginRight: -10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dots: { paddingVertical: 4 },
  msg: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: RADIUS.pill,
    alignSelf: 'center',
  },
  rules: { flexDirection: 'row', gap: 14, justifyContent: 'center' },
  rule: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  saving: { alignItems: 'center', gap: 12, paddingVertical: 48 },
});
