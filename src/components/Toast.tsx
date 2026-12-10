import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FONT, RADIUS, TOAST } from '@/theme';

import { Icon } from './Icon';

interface ToastApi {
  show: (message: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);
const DURATION = 1900;

/**
 * `.toast`: dark pill near the top with a green check, e.g.
 * "Expense saved · −₹349.50 · Groceries". Same in every theme (fixed design colours).
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const [msg, setMsg] = useState<{ id: number; text: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback((text: string) => {
    if (timer.current) clearTimeout(timer.current);
    setMsg({ id: Date.now(), text });
    timer.current = setTimeout(() => setMsg(null), DURATION);
  }, []);
  const api = useMemo(() => ({ show }), [show]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <View pointerEvents="none" style={[styles.host, { top: insets.top + 14 }]}>
        {msg ? (
          <Animated.View
            key={msg.id}
            entering={FadeInUp.duration(180)}
            exiting={FadeOutUp.duration(180)}
            style={styles.pill}
            accessibilityLiveRegion="polite"
            accessibilityRole="alert"
          >
            <Icon name="checkCircle" size={18} color={{ raw: TOAST.icon }} />
            <Text style={styles.text} numberOfLines={1}>
              {msg.text}
            </Text>
          </Animated.View>
        ) : null}
      </View>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error('useToast() must be used inside <ToastProvider>');
  return api;
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 20 },
  pill: {
    backgroundColor: TOAST.bg,
    borderRadius: RADIUS.pill,
    paddingVertical: 10,
    paddingLeft: 12,
    paddingRight: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    boxShadow: TOAST.shadow,
    maxWidth: '92%',
  },
  text: { color: TOAST.ink, fontFamily: FONT.medium, fontSize: 13 },
});
