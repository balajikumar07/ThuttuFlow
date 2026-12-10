import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ColorToken } from '@/theme/tokens';
import { useTheme } from '@/theme';

import { AppText } from './AppText';
import { Icon } from './Icon';
import type { IconName } from './iconNames';

export interface InfoBoxProps {
  icon: IconName;
  children: ReactNode;
  bg?: ColorToken;
  fg?: ColorToken;
  testID?: string;
}

/** `infoBox` in the design: soft tinted panel, 20 px icon, radius 14. Plain text is wrapped. */
export function InfoBox({ icon, children, bg = 'brandSoft', fg = 'link', testID }: InfoBoxProps) {
  const t = useTheme();
  return (
    <View testID={testID} style={[styles.box, { backgroundColor: t.c[bg] }]}>
      <Icon name={icon} size={20} color={fg} />
      <View style={styles.text}>
        {typeof children === 'string' ? <AppText>{children}</AppText> : children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 12,
    paddingLeft: 12,
    paddingRight: 16,
    borderRadius: 14,
    alignItems: 'flex-start',
  },
  text: { flex: 1 },
});
