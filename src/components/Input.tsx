import { useState, type ReactNode } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { FONT, RADIUS, useTheme } from '@/theme';

import { AppText } from './AppText';
import { Icon } from './Icon';
import type { IconName } from './iconNames';

export interface InputProps extends Omit<TextInputProps, 'style'> {
  label: string;
  icon?: IconName;
  /** Muted text before the value, e.g. "₹" or "•••• ". */
  prefix?: string;
  /** Right-side counter, e.g. "3/4". */
  counter?: string;
  /** Amber helper line with a shield icon (e.g. "Never enter full account or card numbers"). */
  help?: string;
  /** Red error line; also turns the border red. */
  error?: string;
  /** Extra control at the right end (e.g. show / hide password). */
  right?: ReactNode;
  testID?: string;
}

/** `input()` in the design: caption label, 48-high subtle field; focus = brand border + soft ring. */
export function Input({
  label,
  icon,
  prefix,
  counter,
  help,
  error,
  right,
  testID,
  onFocus,
  onBlur,
  ...rest
}: InputProps) {
  const t = useTheme();
  const [focused, setFocused] = useState(false);
  const border = error ? t.c.exp : focused ? t.c.brand : t.c.border;
  return (
    <View style={styles.wrap}>
      <AppText variant="caption" color="sub">
        {label}
      </AppText>
      <View
        style={[
          styles.field,
          {
            backgroundColor: t.c.subtle,
            borderColor: border,
            borderWidth: focused || error ? 1.5 : 1,
          },
          focused && !error ? { boxShadow: `0 0 0 4px ${t.c.brandSoft}` } : null,
        ]}
      >
        {icon ? <Icon name={icon} size={20} color="muted" /> : null}
        {prefix ? <AppText color="muted">{prefix}</AppText> : null}
        <TextInput
          {...rest}
          testID={testID}
          accessibilityLabel={label}
          placeholderTextColor={t.c.muted}
          selectionColor={t.c.brand}
          cursorColor={t.c.brand}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[styles.text, { color: t.c.ink }]}
        />
        {right}
        {counter ? (
          <AppText variant="caption" color="muted">
            {counter}
          </AppText>
        ) : null}
      </View>
      {error ? (
        <View style={styles.note}>
          <Icon name="alert" size={16} color="exp" />
          <AppText variant="caption" color="exp">
            {error}
          </AppText>
        </View>
      ) : help ? (
        <View style={styles.note}>
          <Icon name="shieldAlert" size={16} color="warn" />
          <AppText variant="caption" color="warn">
            {help}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  field: {
    height: 48,
    borderRadius: RADIUS.input,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  text: { flex: 1, fontFamily: FONT.regular, fontSize: 14, padding: 0 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
