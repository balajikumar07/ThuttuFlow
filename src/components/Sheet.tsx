import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RADIUS, SCRIM, SHEET_SHADOW, useTheme } from '@/theme';

import { AppText } from './AppText';

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  /** Fixed heights such as ['90%']. Omit to size to content. */
  snapPoints?: (string | number)[];
  footer?: ReactNode;
}

/**
 * Bottom sheet wrapper (`.sheet` in the design): surface, radius 24 top, border top,
 * scrim backdrop, drag handle. Driven by `open` so screens stay declarative.
 */
export function Sheet({ open, onClose, title, children, snapPoints, footer }: SheetProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const ref = useRef<BottomSheetModal>(null);

  useEffect(() => {
    if (open) ref.current?.present();
    else ref.current?.dismiss();
  }, [open]);

  const backdrop = useCallback(
    (p: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...p}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        opacity={1}
        style={[p.style, { backgroundColor: SCRIM }]}
      />
    ),
    [],
  );

  return (
    <BottomSheetModal
      ref={ref}
      onDismiss={onClose}
      snapPoints={snapPoints}
      enableDynamicSizing={!snapPoints}
      backdropComponent={backdrop}
      backgroundStyle={{
        backgroundColor: t.c.surface,
        borderTopLeftRadius: RADIUS.sheet,
        borderTopRightRadius: RADIUS.sheet,
        borderTopWidth: 1,
        borderColor: t.c.border,
        boxShadow: SHEET_SHADOW,
      }}
      handleIndicatorStyle={{ backgroundColor: t.c.strong, width: 40 }}
    >
      <BottomSheetScrollView
        contentContainerStyle={[styles.body, { paddingBottom: 16 + insets.bottom }]}
        keyboardShouldPersistTaps="handled"
      >
        {title ? <AppText variant="title">{title}</AppText> : null}
        {children}
        {footer}
      </BottomSheetScrollView>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({ body: { paddingHorizontal: 16, paddingTop: 4, gap: 16 } });
