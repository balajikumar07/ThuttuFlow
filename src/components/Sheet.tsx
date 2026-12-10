import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RADIUS, SCRIM, SHEET_SHADOW, useTheme } from '@/theme';

import { AppText } from './AppText';

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  /** Fixed height such as '90%'. Omit to size to content (up to 90% of the screen). */
  snapPoints?: (string | number)[];
  footer?: ReactNode;
  testID?: string;
}

/**
 * Bottom sheet (`.sheet` in the design): surface, radius 24 top, border top, scrim, handle.
 * Built on React Native's own Modal so it works everywhere, including Expo Go.
 * Tapping the scrim or Android Back closes it.
 */
export function Sheet({ open, onClose, title, children, snapPoints, footer, testID }: SheetProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const fixed = snapPoints?.[0];
  const fixedHeight =
    typeof fixed === 'number'
      ? fixed
      : typeof fixed === 'string' && fixed.endsWith('%')
        ? (height * Number.parseFloat(fixed)) / 100
        : undefined;

  return (
    <Modal
      visible={open}
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <Pressable
          testID={testID ? `${testID}-scrim` : 'sheet-scrim'}
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={onClose}
          style={[styles.fill, { backgroundColor: SCRIM }]}
        />
        <View
          testID={testID}
          style={[
            styles.sheet,
            {
              backgroundColor: t.c.surface,
              borderColor: t.c.border,
              boxShadow: SHEET_SHADOW,
              maxHeight: height * 0.9,
              height: fixedHeight,
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: t.c.strong }]} />
          <ScrollView
            contentContainerStyle={[styles.body, { paddingBottom: 16 + insets.bottom }]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {title ? <AppText variant="title">{title}</AppText> : null}
            {children}
            {footer}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sheet: {
    borderTopLeftRadius: RADIUS.sheet,
    borderTopRightRadius: RADIUS.sheet,
    borderTopWidth: 1,
  },
  handle: {
    width: 40,
    height: 5,
    borderRadius: 3,
    alignSelf: 'center',
    marginTop: 8,
    marginBottom: 8,
  },
  body: { paddingHorizontal: 16, paddingTop: 4, gap: 16 },
});
